// Session-data based testing: the client keeps session data in localStorage (userInfo, cart) and in
// the `jwt` cookie. These tests forge, tamper with, expire, remove and replay that data and check
// that the server - not the browser - stays in control.
import { test, expect, signIn, recordUserSession } from '../support/fixtures';
import { cartLine } from '../support/api';
import { SEED_PRODUCTS, SEED_USERS, SHIPPING, expectedTotals } from '../support/data';
import { expiredToken, plantSessionCookie, tamperedToken, tokenSignedWith, unsignedToken } from '../support/tokens';

test.describe('Session data manipulation', { tag: '@session' }, () => {
  test('TC-SES-01 forged userInfo in localStorage without a server session gets no data and is logged out', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() =>
      localStorage.setItem('userInfo', JSON.stringify({ _id: '64b000000000000000000001', name: 'Mallory', email: 'mallory@evil.test', isAdmin: false })),
    );
    const ordersCall = page.waitForResponse('**/api/orders/mine');
    await page.goto('/profile');
    expect((await ordersCall).status()).toBe(401);
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('userInfo'))).toBeNull();
  });

  test('TC-SES-02 customer who flips isAdmin=true in localStorage still gets no admin data', async ({ page, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await page.evaluate(() => {
      const u = JSON.parse(localStorage.getItem('userInfo')!);
      localStorage.setItem('userInfo', JSON.stringify({ ...u, isAdmin: true }));
    });
    const usersCall = page.waitForResponse((r) => r.url().endsWith('/api/users') && r.request().method() === 'GET');
    await page.goto('/admin/userlist');
    expect((await usersCall).ok()).toBe(false);
    await expect(page.getByText(SEED_USERS.admin.email)).toHaveCount(0);
    await expect(page.getByText(SEED_USERS.john.email)).toHaveCount(0);
  });

  test('TC-SES-03 session cookie whose payload is edited to another user id is rejected', async ({ page, context, customer, adminApi }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    const jwt = (await context.cookies()).find((c) => c.name === 'jwt')!;
    await plantSessionCookie(context, tamperedToken(jwt.value, { userId: adminApi.user!._id }));

    expect((await page.request.get('/api/users')).status()).toBe(401);
    expect((await page.request.get('/api/users/profile')).status()).toBe(401);
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-SES-04 token signed with a guessable secret (the README example "abc123") is rejected', async ({ page, context, adminApi }) => {
    await page.goto('/');
    await plantSessionCookie(context, tokenSignedWith('abc123', adminApi.user!._id));
    expect((await page.request.get('/api/users')).status()).toBe(401);
  });

  test('TC-SES-05 unsigned "alg: none" token is rejected', async ({ page, context, adminApi }) => {
    await page.goto('/');
    await plantSessionCookie(context, unsignedToken(adminApi.user!._id));
    expect((await page.request.get('/api/users/profile')).status()).toBe(401);
  });

  test('TC-SES-06 expired session token is rejected and the UI sends the user to log in again', async ({ page, context, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await plantSessionCookie(context, expiredToken(customer.user!._id));
    expect((await page.request.get('/api/users/profile')).status()).toBe(401);
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('userInfo'))).toBeNull();
  });

  test('TC-SES-07 server session cookie removed while the browser still believes it is logged in', async ({ page, context, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await context.clearCookies();
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-SES-08 price edited in the stored cart is ignored; the order is charged at catalogue price', async ({ page, shop, customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([{ ...cartLine(airpods, 1), price: 0.01 }], {
      shippingAddress: SHIPPING, itemsPrice: '0.01', shippingPrice: '0.00', taxPrice: '0.00', totalPrice: '0.01',
    });
    await page.goto('/placeorder');
    await shop.checkout.placeOrderButton.click();
    await expect(page).toHaveURL(/\/order\/[a-f\d]{24}$/);

    const expected = expectedTotals([{ price: SEED_PRODUCTS.airpods.price, qty: 1 }]);
    await expect(shop.checkout.summary('Total')).toHaveText(`$${expected.totalPrice}`);
    const order = await (await page.request.get(`/api/orders/${page.url().split('/').pop()}`)).json();
    expect(order.totalPrice).toBe(expected.totalPrice);
    expect(order.orderItems[0].price).toBe(SEED_PRODUCTS.airpods.price);
  });

  test('TC-SES-09 quantity above stock edited into the stored cart is refused by the server', async ({ page, shop, customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([cartLine(airpods, 50)], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/orders') && r.request().method() === 'POST'),
      shop.checkout.placeOrderButton.click(),
    ]);
    expect(res.status(), 'order for 50 units when only 10 are in stock').toBe(400);
  });

  test('TC-SES-10 cart and shipping details are not inherited by the next user of the same browser', async ({ page, shop, customer, newApi }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(airpods._id);
    await shop.product.add(2);
    await shop.header.logout();
    await expect(page).toHaveURL(/\/login$/);

    const next = await newApi();
    await next.register();
    await shop.login.login(next.credentials!.email, next.credentials!.password);
    await expect(shop.header.userMenu).toHaveText(next.user!.name);
    await expect(shop.header.cartBadge).toHaveCount(0);
    await shop.cart.goto();
    await expect(shop.cart.empty).toBeVisible();
  });

  test('TC-SES-11 replaying a recorded user session: anonymous replay is refused, replay by another user stays bound to that user', async ({ page, shop, customer, newApi }) => {
    // 1. Record a real user session (user-session based testing).
    const calls = await recordUserSession(page);
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(airpods._id);
    await shop.product.add(1);
    await shop.cart.checkout.click();
    await shop.checkout.fillShipping();
    await shop.checkout.choosePayPal();
    await shop.checkout.placeOrderButton.click();
    await expect(page).toHaveURL(/\/order\/[a-f\d]{24}$/);
    const recorded = calls.filter((c) => !c.url.includes('/api/users/auth'));
    expect(recorded.some((c) => c.method === 'POST' && c.url.endsWith('/api/orders'))).toBe(true);

    // 2. Replay every recorded request without any session.
    const anonymous = await newApi();
    for (const c of recorded) {
      const res = await anonymous.ctx.fetch(c.url, { method: c.method, data: c.body ?? undefined, headers: c.body ? { 'content-type': 'application/json' } : {} });
      const isPublic = c.method === 'GET' && /\/api\/(products|config)/.test(c.url);
      expect.soft(res.status(), `${c.method} ${c.url} replayed anonymously`).toBe(isPublic ? 200 : 401);
    }

    // 3. Replay the order submission with somebody else's session.
    const other = await newApi();
    await other.register();
    const before = (await (await customer.ctx.get('/api/orders/mine')).json()).length;
    const placeOrder = recorded.find((c) => c.method === 'POST' && c.url.endsWith('/api/orders'))!;
    const replay = await other.ctx.post(placeOrder.url, { data: JSON.parse(placeOrder.body!) });
    expect(replay.status(), await replay.text()).toBe(201);
    expect((await replay.json()).user).toBe(other.user!._id);
    expect((await (await customer.ctx.get('/api/orders/mine')).json()).length).toBe(before);
  });
});

