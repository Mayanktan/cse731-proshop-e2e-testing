// Bypass testing through the browser (Offutt et al.): the client-side restrictions of the UI are
// bypassed - by editing the DOM, intercepting and rewriting requests, or leaving the intended
// navigation flow - to check that the server enforces the same rules.
import { test, expect, signIn } from '../support/fixtures';
import { cartLine } from '../support/api';
import { SEED_PRODUCTS, SHIPPING } from '../support/data';

test.describe('Bypass testing via the UI', { tag: '@bypass' }, () => {
  test('TC-BYP-UI-01 [value] review rating rewritten in transit to 100 (select only offers 1-5) is refused', async ({ page, shop, adminApi, customer }) => {
    const product = await adminApi.createProduct();
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(product._id);
    await page.route('**/api/products/*/reviews', (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      return route.continue({ postData: JSON.stringify({ ...body, rating: 100 }) });
    });
    const [res] = await Promise.all([
      page.waitForResponse('**/api/products/*/reviews'),
      shop.product.review(5, 'Tampered rating'),
    ]);
    expect(res.status()).toBe(400);
    expect((await adminApi.product(product._id)).rating).toBeLessThanOrEqual(5);
  });

  test('TC-BYP-UI-02 [value] extra quantity option injected into the DOM cannot order more than the stock', async ({ page, shop, customer }) => {
    const mouse = await customer.productByName(SEED_PRODUCTS.mouse.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(mouse._id);
    await shop.product.qty.evaluate((select: HTMLSelectElement) => select.add(new Option('40', '40')));
    await shop.product.add(40);
    await shop.cart.checkout.click();
    await shop.checkout.fillShipping();
    await shop.checkout.choosePayPal();
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/orders') && r.request().method() === 'POST'),
      shop.checkout.placeOrderButton.click(),
    ]);
    expect(res.status(), 'ordering 40 units when 7 are in stock').toBe(400);
  });

  test('TC-BYP-UI-03 [control] re-enabling the disabled "Add To Cart" of a sold-out product cannot produce an order', async ({ page, shop, customer }) => {
    const echo = await customer.productByName(SEED_PRODUCTS.echoDot.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(echo._id);
    // Layer 1: React keeps honouring its own `disabled` prop, so editing the DOM attribute is not enough.
    await shop.product.addToCart.evaluate((b: HTMLButtonElement) => b.removeAttribute('disabled'));
    await shop.product.addToCart.click({ force: true });
    await expect(page).toHaveURL(new RegExp(`/product/${echo._id}$`));

    // Layer 2: put the sold-out item straight into the stored cart and submit it.
    await shop.seedCart([cartLine(echo, 1)], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/orders') && r.request().method() === 'POST'),
      shop.checkout.placeOrderButton.click(),
    ]);
    expect(res.status(), 'ordering an out-of-stock product').toBe(400);
  });

  test('TC-BYP-UI-04 [control] skipping checkout steps by typing URLs sends the user back to the missing step', async ({ page, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await page.goto('/placeorder');
    await expect(page).toHaveURL(/\/shipping$/);
    await page.goto('/payment');
    await expect(page).toHaveURL(/\/shipping$/);
  });

  test('TC-BYP-UI-05 [control] an empty cart cannot be submitted as an order', async ({ page, shop, customer }) => {
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    await expect(page.getByText('Your cart is empty')).toBeVisible();
    await expect(shop.checkout.placeOrderButton).toBeDisabled();
  });

  test('TC-BYP-UI-06 [control] double-clicking "Place Order" on a slow network creates exactly one order', async ({ page, shop, customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.seedCart([cartLine(airpods, 1)], { shippingAddress: SHIPPING });
    await page.goto('/placeorder');
    await page.route('**/api/orders', async (r) => {
      if (r.request().method() === 'POST') await new Promise((res) => setTimeout(res, 1500));
      await r.continue();
    });
    await shop.checkout.placeOrderButton.dblclick();
    await expect(page).toHaveURL(/\/order\/[a-f\d]{24}$/, { timeout: 10_000 });
    await page.waitForTimeout(1500); // let any second submission land
    expect(await (await customer.ctx.get('/api/orders/mine')).json()).toHaveLength(1);
  });

  test('TC-BYP-UI-07 [value] removing type="email" from the register form cannot create an account with a malformed email', async ({ page, shop }) => {
    await shop.register.goto();
    await shop.register.email.evaluate((input: HTMLInputElement) => (input.type = 'text'));
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/users') && r.request().method() === 'POST'),
      shop.register.register({ name: 'Bypass Tester', email: `no-at-sign-${Date.now()}`, password: 'Passw0rd!' }),
    ]);
    expect(res.status()).toBe(400);
  });
});
