// Network failure handling. Faults are injected on the client side with page.route() (server errors,
// dropped connections, slow responses) and context.setOffline() (no connectivity at all).
import { test, expect, signIn } from '../support/fixtures';
import { cartLine } from '../support/api';
import { SEED_PRODUCTS, SHIPPING } from '../support/data';

const PRODUCT_LIST = /\/api\/products(\?.*)?$/;

test.describe('Network failures', { tag: '@network' }, () => {
  test('TC-NET-01 product list API returns 500: the server message is shown and the app stays usable', async ({ page, shop }) => {
    await page.route(PRODUCT_LIST, (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Database unavailable' }) }),
    );
    await page.goto('/');
    await expect(shop.errorAlert.filter({ hasText: 'Database unavailable' })).toBeVisible();
    await expect(shop.header.searchBox).toBeVisible();
  });

  test('TC-NET-02 product list request fails at network level: an error is shown instead of a blank page', async ({ page, shop }) => {
    await page.route(PRODUCT_LIST, (r) => r.abort('connectionrefused'));
    await page.goto('/');
    await expect(shop.errorAlert.first()).toBeVisible();
    await expect(shop.errorAlert.first()).not.toBeEmpty();
    await expect(shop.header.searchBox).toBeVisible();
  });

  test('TC-NET-03 login while offline shows an error and keeps the form; login works once back online', async ({ page, context, shop, customer }) => {
    const { email, password } = customer.credentials!;
    await shop.login.goto();
    await context.setOffline(true);
    await shop.login.login(email, password);
    await expect(shop.errorToast).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(shop.login.email).toHaveValue(email);

    await context.setOffline(false);
    await shop.login.submit.click();
    await expect(page).toHaveURL('/');
    await expect(shop.header.userMenu).toHaveText(customer.user!.name);
  });

  test('TC-NET-04 connection drops while placing an order: error is shown, the cart is kept, no crash', { tag: '@critical' }, async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([cartLine(airpods, 1)], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    await page.route('**/api/orders', (r) => (r.request().method() === 'POST' ? r.abort('connectionfailed') : r.continue()));

    await shop.checkout.placeOrderButton.click();
    await expect(page.locator('.Toastify__toast--error, .alert-danger').first()).toBeVisible();
    await expect(page).toHaveURL(/\/placeorder$/);
    await expect(shop.checkout.placeOrderButton).toBeVisible();
    await expect(shop.header.cartBadge).toHaveText('1');
  });

  test('TC-NET-05 server error while placing an order: the reason is shown and the user can retry', async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([cartLine(airpods, 1)], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    let failNext = true;
    await page.route('**/api/orders', (r) => {
      if (r.request().method() === 'POST' && failNext) {
        failNext = false;
        return r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Order service temporarily unavailable' }) });
      }
      return r.continue();
    });

    await shop.checkout.placeOrderButton.click();
    await expect(page.getByText('Order service temporarily unavailable').first()).toBeVisible();
    await shop.checkout.placeOrderButton.click();
    await expect(page).toHaveURL(/\/order\/[a-f\d]{24}$/);
  });

  test('TC-NET-06 order details cannot be loaded: an error is shown instead of a blank page', async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await page.route(`**/api/orders/${order._id}`, (r) => r.abort('connectionreset'));
    await shop.order.goto(order._id);
    await expect(shop.errorAlert.first()).toBeVisible();
    await expect(shop.header.userMenu).toBeVisible();
  });

  test('TC-NET-07 logout while offline still signs the user out locally (or tells them it failed)', async ({ page, context, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await context.setOffline(true);
    await shop.header.logout();
    // Either outcome is acceptable; silently staying signed in is not.
    const signedOut = shop.header.signInLink;
    const toldItFailed = shop.errorToast.filter({ hasText: /log ?out|connection|network|offline|failed/i });
    await expect(signedOut.or(toldItFailed).first()).toBeVisible();
  });

  test('TC-NET-08 slow product details response shows a loading indicator, then the product', async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    await page.route(`**/api/products/${airpods._id}`, async (r) => {
      await new Promise((res) => setTimeout(res, 2500));
      await r.continue();
    });
    await shop.product.goto(airpods._id);
    await expect(page.locator('.spinner-border').first()).toBeVisible();
    await expect(shop.product.title).toHaveText(airpods.name, { timeout: 10_000 });
    await expect(page.locator('.spinner-border')).toHaveCount(0);
  });

  test('TC-NET-09 review submission fails on the server: error toast shown and the typed review is kept', async ({ page, shop, adminApi, customer }) => {
    const product = await adminApi.createProduct();
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(product._id);
    await page.route('**/api/products/*/reviews', (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Could not save review' }) }),
    );
    await shop.product.review(5, 'Network test review');
    await expect(shop.errorToast).toHaveText('Could not save review');
    await expect(shop.product.comment).toHaveValue('Network test review');
  });

  test('TC-NET-10 admin product update is lost in transit: error shown, admin stays on the form with the edits', async ({ page, shop, adminApi }) => {
    const product = await adminApi.createProduct();
    await signIn(page, 'admin@email.com', '123456');
    await page.goto(`/admin/product/${product._id}/edit`);
    await expect(shop.admin.productField('Name')).toHaveValue(product.name);
    await page.route(`**/api/products/${product._id}`, (r) => (r.request().method() === 'PUT' ? r.abort('connectionfailed') : r.continue()));

    await shop.admin.productField('Name').fill('Edited while offline');
    await shop.admin.updateButton.click();
    await expect(shop.errorToast).toBeVisible();
    await expect(page).toHaveURL(`/admin/product/${product._id}/edit`);
    await expect(shop.admin.productField('Name')).toHaveValue('Edited while offline');
    expect((await adminApi.product(product._id)).name).toBe(product.name);
  });

  test('TC-NET-11 session expires just before placing an order: user is sent to log in and no order is created', async ({ page, context, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([cartLine(airpods, 1)], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    await context.clearCookies();

    await shop.checkout.placeOrderButton.click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await (await customer.ctx.get('/api/orders/mine')).json()).toHaveLength(0);
  });

  test('TC-NET-12 product that no longer exists shows "Product not found"', async ({ page, shop, adminApi }) => {
    const product = await adminApi.createProduct();
    await adminApi.ctx.delete(`/api/products/${product._id}`);
    await shop.product.goto(product._id);
    await expect(shop.errorAlert).toHaveText('Product not found');
    await expect(page.getByRole('link', { name: 'Go Back' })).toBeVisible();
  });
});
