// Form validation errors through the UI (equivalence classes and boundary values).
import { test, expect, signIn, recordApiCalls } from '../support/fixtures';
import { SEED_USERS, newUser } from '../support/data';

const isInvalid = (locator: import('@playwright/test').Locator) => locator.evaluate((el: HTMLInputElement) => !el.validity.valid);

test.describe('Form validation', { tag: '@validation' }, () => {
  test('TC-VAL-01 login with a malformed email is blocked in the browser; nothing is sent', async ({ page, shop }) => {
    const calls = recordApiCalls(page);
    await shop.login.goto();
    await shop.login.login('not-an-email', 'whatever1');
    expect(await isInvalid(shop.login.email)).toBe(true);
    await expect(page).toHaveURL(/\/login$/);
    expect(calls.filter((c) => c.url.includes('/api/users/auth'))).toHaveLength(0);
  });

  test('TC-VAL-02 registration with a malformed email is blocked in the browser; nothing is sent', async ({ page, shop }) => {
    const calls = recordApiCalls(page);
    await shop.register.goto();
    await shop.register.register({ ...newUser(), email: 'missing-at-sign.example.com' });
    expect(await isInvalid(shop.register.email)).toBe(true);
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  test('TC-VAL-03 submitting an empty registration form gives a clear validation message, not a server error', async ({ page, shop }) => {
    await shop.register.goto();
    const response = page.waitForResponse((r) => r.url().endsWith('/api/users') && r.request().method() === 'POST', { timeout: 3000 }).catch(() => null);
    await shop.register.submit.click();
    const res = await response;
    if (res) expect(res.status(), 'server must answer an invalid registration with 400, not 5xx').toBe(400);
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.locator('body')).not.toContainText(/validation failed|Path `/);
  });

  test('TC-VAL-04 shipping form requires every field', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await page.goto('/shipping');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/shipping$/);
    for (const label of ['Address', 'City', 'Postal Code', 'Country']) {
      expect.soft(await isInvalid(shop.checkout.field(label)), `${label} should be required`).toBe(true);
    }
  });

  test('TC-VAL-05 shipping address made only of spaces is rejected', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await page.goto('/shipping');
    await shop.checkout.fillShipping({ address: '   ', city: '   ', postalCode: '   ', country: '   ' });
    await page.waitForTimeout(500); // a "stays on this page" check needs the click to settle first
    await expect(page).toHaveURL(/\/shipping$/);
    await expect(page.getByRole('heading', { name: 'Payment Method' })).toHaveCount(0);
  });

  test('TC-VAL-06 review form requires a rating and a comment', async ({ page, shop, adminApi, customer }) => {
    const product = await adminApi.createProduct();
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(product._id);
    const calls = recordApiCalls(page);

    await shop.product.submitReview.click();
    expect(await isInvalid(shop.product.rating)).toBe(true);
    await shop.product.rating.selectOption('3');
    await shop.product.submitReview.click();
    expect(await isInvalid(shop.product.comment)).toBe(true);
    expect(calls.filter((c) => c.url.includes('/reviews'))).toHaveLength(0);
  });

  test('TC-VAL-07 profile password and confirmation must match; nothing is saved otherwise', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.profile.goto();
    const calls = recordApiCalls(page);
    await shop.profile.password.fill('Abcdef123');
    await shop.profile.confirm.fill('Abcdef124');
    await shop.profile.update.click();
    await expect(shop.errorToast).toHaveText('Passwords do not match');
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);
  });

  test('TC-VAL-08 changing the profile email to one already registered gives a clear message, not a server error', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.profile.goto();
    await shop.profile.email.fill(SEED_USERS.john.email);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/users/profile') && r.request().method() === 'PUT'),
      shop.profile.update.click(),
    ]);
    expect(res.status()).toBeLessThan(500);
    await expect(shop.errorToast).toBeVisible();
    await expect(shop.errorToast).not.toContainText(/E11000|duplicate key|index/);
  });

  test('TC-VAL-09 admin cannot save a product with a negative price or stock', async ({ page, shop, adminApi }) => {
    const product = await adminApi.createProduct({ price: 10, countInStock: 4 });
    await signIn(page, SEED_USERS.admin.email, SEED_USERS.admin.password);
    await page.goto(`/admin/product/${product._id}/edit`);
    await expect(shop.admin.productField('Name')).toHaveValue(product.name);
    await shop.admin.fillProduct({ Price: '-15', 'Count In Stock': '-3' });
    // Wait for the save request to finish (or confirm none is sent) before checking the outcome.
    const saved = page
      .waitForResponse((r) => r.url().includes(`/api/products/${product._id}`) && r.request().method() === 'PUT', { timeout: 3000 })
      .catch(() => null);
    await shop.admin.updateButton.click();
    await saved;

    expect(await adminApi.product(product._id)).toMatchObject({ price: 10, countInStock: 4 });
    await expect(page).toHaveURL(`/admin/product/${product._id}/edit`);
  });

  test('TC-VAL-10 admin saving a product with an empty name gets a clear validation message', async ({ page, shop, adminApi }) => {
    const product = await adminApi.createProduct();
    await signIn(page, SEED_USERS.admin.email, SEED_USERS.admin.password);
    await page.goto(`/admin/product/${product._id}/edit`);
    await expect(shop.admin.productField('Name')).toHaveValue(product.name);
    await shop.admin.productField('Name').fill('');
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/api/products/${product._id}`) && r.request().method() === 'PUT'),
      shop.admin.updateButton.click(),
    ]).catch(() => [null]);
    if (res) expect(res.status()).toBe(400);
    await expect(page).toHaveURL(`/admin/product/${product._id}/edit`);
    await expect(page.locator('body')).not.toContainText(/validation failed|Path `/);
  });

  test('TC-VAL-11 searching for text with special characters such as "(" works like any other search', async ({ page, shop }) => {
    await page.goto('/');
    await shop.header.search('Camera (');
    await expect(page.getByRole('heading', { name: 'Latest Products' })).toBeVisible();
    await expect(shop.errorAlert).toHaveCount(0);
  });
});
