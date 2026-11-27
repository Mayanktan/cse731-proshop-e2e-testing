// Registration, authentication and profile management (UI end-to-end).
import { test, expect, signIn, recordApiCalls } from '../support/fixtures';
import { newUser } from '../support/data';

test.describe('Registration and authentication', { tag: '@auth' }, () => {
  test('TC-AUTH-01 new visitor registers and is signed in; account is stored in the database', async ({ page, shop, newApi }) => {
    const u = newUser();
    await shop.register.goto();
    await shop.register.register(u);

    await expect(page).toHaveURL('/');
    await expect(shop.header.userMenu).toHaveText(u.name);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('userInfo') || 'null'));
    expect(stored).toMatchObject({ name: u.name, email: u.email, isAdmin: false });

    // Database check through an independent session: the new credentials work.
    const api = await newApi();
    const user = await api.login(u.email, u.password);
    expect(user).toMatchObject({ name: u.name, email: u.email, isAdmin: false });
  });

  test('TC-AUTH-02 registered user logs in; session cookie is HttpOnly and SameSite=Strict', async ({ page, shop, customer, context }) => {
    const { email, password, name } = customer.credentials!;
    await shop.login.goto();
    await shop.login.login(email, password);

    await expect(page).toHaveURL('/');
    await expect(shop.header.userMenu).toHaveText(name);
    const jwt = (await context.cookies()).find((c) => c.name === 'jwt');
    expect(jwt, 'session cookie set').toBeTruthy();
    expect(jwt!.httpOnly).toBe(true);
    expect(jwt!.sameSite).toBe('Strict');
    expect(await page.evaluate(() => document.cookie)).not.toContain('jwt=');
  });

  test('TC-AUTH-03 logout ends the session in the browser and protected pages need login again', async ({ page, shop, customer, context }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.profile.goto();
    await expect(shop.profile.name).toHaveValue(customer.user!.name);

    await shop.header.logout();

    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('userInfo'))).toBeNull();
    expect((await context.cookies()).find((c) => c.name === 'jwt')).toBeUndefined();
    await shop.profile.goto();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-AUTH-04 wrong password is rejected with a generic message', async ({ page, shop, customer }) => {
    await shop.login.goto();
    await shop.login.login(customer.credentials!.email, 'WrongPass99');
    await expect(shop.errorToast).toHaveText('Invalid email or password');
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('userInfo'))).toBeNull();
  });

  test('TC-AUTH-05 unknown email gets the same message as a wrong password (no account enumeration)', async ({ shop }) => {
    await shop.login.goto();
    await shop.login.login(newUser().email, 'Whatever123');
    await expect(shop.errorToast).toHaveText('Invalid email or password');
  });

  test('TC-AUTH-06 registering an email that already exists is refused', async ({ page, shop, customer }) => {
    await shop.register.goto();
    await shop.register.register({ ...newUser(), email: customer.credentials!.email });
    await expect(shop.errorToast).toHaveText('User already exists');
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-AUTH-07 mismatched password confirmation is caught before any request is sent', async ({ page, shop }) => {
    const calls = recordApiCalls(page);
    await shop.register.goto();
    await shop.register.register(newUser(), 'Different123');
    await expect(shop.errorToast).toHaveText('Passwords do not match');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  test('TC-AUTH-08 login honours the redirect parameter (checkout entry point)', async ({ page, shop, customer }) => {
    await shop.login.goto('/shipping');
    await shop.login.login(customer.credentials!.email, customer.credentials!.password);
    await expect(page).toHaveURL(/\/shipping$/);
    await expect(page.getByRole('heading', { name: 'Shipping' })).toBeVisible();
  });

  test('TC-AUTH-09 user updates their name on the profile page; change is persisted', async ({ page, shop, customer, newApi }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.profile.goto();
    const newName = `${customer.user!.name} Renamed`;
    await shop.profile.name.fill(newName);
    await shop.profile.update.click();

    await expect(shop.successToast).toHaveText('Profile updated successfully');
    await expect(shop.header.userMenu).toHaveText(newName);
    await page.reload();
    await expect(shop.profile.name).toHaveValue(newName);

    const api = await newApi();
    expect((await api.login(customer.credentials!.email, customer.credentials!.password)).name).toBe(newName);
  });

  test('TC-AUTH-10 user changes password; old password stops working and the new one works', async ({ page, shop, customer, newApi }) => {
    const { email, password } = customer.credentials!;
    await signIn(page, email, password);
    await shop.profile.goto();
    await shop.profile.password.fill('N3wSecret!');
    await shop.profile.confirm.fill('N3wSecret!');
    await shop.profile.update.click();
    await expect(shop.successToast).toHaveText('Profile updated successfully');

    const api = await newApi();
    expect((await api.ctx.post('/api/users/auth', { data: { email, password } })).status()).toBe(401);
    expect((await api.ctx.post('/api/users/auth', { data: { email, password: 'N3wSecret!' } })).status()).toBe(200);
  });

  test('TC-AUTH-11 session survives a page reload and is shared with a new tab', async ({ page, shop, customer, context }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await page.reload();
    await expect(shop.header.userMenu).toHaveText(customer.user!.name);

    const tab = await context.newPage();
    await tab.goto('/profile');
    await expect(tab.getByLabel('Email Address')).toHaveValue(customer.credentials!.email);
    await tab.close();
  });

  test('TC-AUTH-12 email addresses are case-insensitive at login', async ({ page, shop, newApi }) => {
    const u = newUser();
    const mixedCase = u.email.replace(/^./, (c) => c.toUpperCase()).replace('@e2e.test', '@E2E.Test');
    const api = await newApi();
    await api.register({ ...u, email: mixedCase });

    await shop.login.goto();
    await shop.login.login(mixedCase.toLowerCase(), u.password);
    await expect(page).toHaveURL('/');
    await expect(shop.header.userMenu).toHaveText(u.name);
  });
});
