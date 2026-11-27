// Critical business workflow: browse -> cart -> checkout -> order -> payment -> fulfilment.
import { test, expect, signIn } from '../support/fixtures';
import { SEED_PRODUCTS, SEED_USERS, SHIPPING, expectedTotals, money, newUser } from '../support/data';

test.describe('Shopping and checkout workflow', { tag: '@workflow' }, () => {
  test('TC-WF-01 new customer registers, searches, buys 2 items and the order is stored correctly', { tag: '@critical' }, async ({ page, shop, stockedProduct }) => {
    // The test's own product (same price as the seeded AirPods), so the shared seed stock is never used up.
    const airpods = stockedProduct;
    await shop.register.goto();
    await shop.register.register(newUser());
    await expect(page).toHaveURL('/');

    await shop.header.search(airpods.name);
    await expect(page).toHaveURL(/\/search\//);
    await page.getByRole('link', { name: airpods.name }).click();
    await expect(shop.product.title).toHaveText(airpods.name);
    await shop.product.add(2);

    await expect(shop.cart.row(airpods.name)).toBeVisible();
    await expect(shop.cart.subtotal).toContainText('Subtotal (2) items');
    await expect(shop.cart.subtotal).toContainText('$179.98');
    await expect(shop.header.cartBadge).toHaveText('2');

    await shop.cart.checkout.click();
    await expect(page).toHaveURL(/\/shipping$/);
    await shop.checkout.fillShipping();
    await expect(page).toHaveURL(/\/payment$/);
    await shop.checkout.choosePayPal();
    await expect(page).toHaveURL(/\/placeorder$/);

    const t = expectedTotals([{ price: airpods.price, qty: 2 }]);
    await expect(shop.checkout.summary('Items')).toHaveText(`$${money(t.itemsPrice)}`);
    await expect(shop.checkout.summary('Shipping')).toHaveText(`$${money(t.shippingPrice)}`);
    await expect(shop.checkout.summary('Tax')).toHaveText(`$${money(t.taxPrice)}`);
    await expect(shop.checkout.summary('Total')).toHaveText(`$${money(t.totalPrice)}`);

    await shop.checkout.placeOrderButton.click();
    await expect(page).toHaveURL(/\/order\/[a-f\d]{24}$/);
    const orderId = page.url().split('/').pop()!;
    await expect(shop.order.heading).toHaveText(`Order ${orderId}`);
    await expect(shop.order.paymentStatus()).toHaveText('Not Paid');
    await expect(shop.order.deliveryStatus()).toHaveText('Not Delivered');
    await expect(shop.checkout.summary('Total')).toHaveText(`$${t.totalPrice}`);
    await expect(shop.header.cartBadge).toHaveCount(0);

    // Database state, read back through the API with the same session.
    const orders = await (await page.request.get('/api/orders/mine')).json();
    const order = orders.find((o: any) => o._id === orderId);
    expect(order).toMatchObject({ ...t, isPaid: false, isDelivered: false, paymentMethod: 'PayPal', shippingAddress: SHIPPING });
    expect(order.orderItems).toEqual([expect.objectContaining({ name: airpods.name, qty: 2, price: airpods.price })]);
  });

  test('TC-WF-02 guest can fill a cart but must sign in to check out; the cart survives sign-in', async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    await shop.product.goto(airpods._id);
    await shop.product.add(1);
    await shop.cart.checkout.click();

    await expect(page).toHaveURL(/\/login\?redirect=\/shipping$/);
    await shop.login.login(customer.credentials!.email, customer.credentials!.password);
    await expect(page).toHaveURL(/\/shipping$/);
    await expect(shop.header.cartBadge).toHaveText('1');
  });

  test('TC-WF-03 cart quantities can be changed and items removed; cart persists across reloads', async ({ page, shop, adminApi }) => {
    const [airpods, mouse] = await Promise.all([
      adminApi.createProduct({ price: SEED_PRODUCTS.airpods.price, countInStock: 10 }),
      adminApi.createProduct({ price: SEED_PRODUCTS.mouse.price, countInStock: 10 }),
    ]);
    const [a, m] = [airpods, mouse];
    await shop.product.goto(a._id);
    await shop.product.add(1);
    await shop.product.goto(m._id);
    await shop.product.add(2);
    await expect(shop.cart.subtotal).toContainText('Subtotal (3) items');
    await expect(shop.cart.subtotal).toContainText('$189.97');

    await shop.cart.setQty(airpods.name, 3);
    await expect(shop.cart.subtotal).toContainText('Subtotal (5) items');
    await expect(shop.cart.subtotal).toContainText('$369.95');

    await shop.cart.remove(mouse.name);
    await expect(shop.cart.row(mouse.name)).toHaveCount(0);
    await expect(shop.cart.subtotal).toContainText('$269.97');

    await page.reload();
    await expect(shop.cart.row(airpods.name).locator('select')).toHaveValue('3');
    await shop.cart.remove(airpods.name);
    await expect(shop.cart.empty).toBeVisible();
    await expect(shop.cart.checkout).toBeDisabled();
  });

  test('TC-WF-04 out-of-stock product cannot be added to the cart', async ({ shop, customer }) => {
    const echo = await customer.productByName(SEED_PRODUCTS.echoDot.name);
    await shop.product.goto(echo._id);
    await expect(shop.product.status).toContainText('Out Of Stock');
    await expect(shop.product.addToCart).toBeDisabled();
    await expect(shop.product.qty).toHaveCount(0);
  });

  test('TC-WF-05 quantity choices are limited to the stock on hand', async ({ shop, adminApi }) => {
    const product = await adminApi.createProduct({ countInStock: 3 });
    await shop.product.goto(product._id);
    await expect(shop.product.qty.locator('option')).toHaveText(['1', '2', '3']);
  });

  test('TC-WF-06 customer reviews a product; rating and review count update; a second review is refused', async ({ page, shop, adminApi, customer }) => {
    const product = await adminApi.createProduct();
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.product.goto(product._id);
    await expect(page.getByText('No Reviews')).toBeVisible();

    await shop.product.review(4, 'Solid build quality, works as described.');
    await expect(shop.successToast).toHaveText('Review created successfully');
    await expect(shop.product.reviews.filter({ hasText: customer.user!.name })).toContainText('Solid build quality');
    await expect(page.getByText('1 reviews')).toBeVisible();

    await shop.product.review(5, 'Trying to review twice');
    await expect(shop.errorToast).toHaveText('Product already reviewed');
    expect(await adminApi.product(product._id)).toMatchObject({ numReviews: 1, rating: 4 });
  });

  test('TC-WF-07 placed orders are listed in the customer profile and open from there', async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    await signIn(page, customer.credentials!.email, customer.credentials!.password);
    await shop.profile.goto();

    const row = shop.profile.orders.filter({ hasText: order._id });
    await expect(row).toContainText(String(order.totalPrice));
    await row.getByRole('button', { name: 'Details' }).click();
    await expect(shop.order.heading).toHaveText(`Order ${order._id}`);
  });

  test('TC-WF-08 paid order is marked delivered by an admin and the customer sees it delivered', { tag: '@critical' }, async ({ page, shop, customer, stockedProduct }) => {
    const airpods = stockedProduct;
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const pay = await customer.pay(order._id, order.totalPrice);
    expect(pay.status(), await pay.text()).toBe(200);

    await signIn(page, SEED_USERS.admin.email, SEED_USERS.admin.password);
    await shop.header.openAdmin('Orders');
    await expect(page).toHaveURL(/\/admin\/orderlist$/);
    await shop.admin.row(order._id).getByRole('button', { name: 'Details' }).click();
    await expect(shop.order.paymentStatus()).toContainText('Paid on');
    await expect(shop.order.deliveryStatus()).toHaveText('Not Delivered');

    await shop.order.markDelivered.click();
    await expect(shop.order.deliveryStatus()).toContainText('Delivered on');
    await expect(shop.order.markDelivered).toHaveCount(0);

    const mine = await (await customer.ctx.get('/api/orders/mine')).json();
    expect(mine.find((o: any) => o._id === order._id)).toMatchObject({ isPaid: true, isDelivered: true });
  });

  test('TC-WF-09 product search finds matches and shows nothing for unknown terms', async ({ page, shop }) => {
    await page.goto('/');
    await shop.header.search('iphone');
    await expect(shop.productCards().filter({ hasText: SEED_PRODUCTS.iphone.name })).toHaveCount(1);
    await expect(shop.productCards().filter({ hasText: SEED_PRODUCTS.airpods.name })).toHaveCount(0);

    await shop.header.search('zz-no-such-product-zz');
    await expect(page.getByRole('heading', { name: 'Latest Products' })).toBeVisible();
    await expect(shop.productCards()).toHaveCount(0);
    await page.getByRole('link', { name: 'Go Back' }).click();
    await expect(page).toHaveURL('/');
  });

  test('TC-WF-10 catalogue is paginated eight products per page and the page links navigate', async ({ page, shop, adminApi }) => {
    const first = await (await adminApi.ctx.get('/api/products')).json();
    for (let i = first.pages > 1 ? 0 : 3; i > 0; i -= 1) await adminApi.createProduct();

    await page.goto('/');
    await expect(shop.productCards()).toHaveCount(8);
    const page1 = await shop.productCards().locator('.product-title').allTextContents();

    // Server-side pagination: page 2 reached by URL shows different products.
    await page.goto('/page/2');
    await expect(shop.productCards().first()).toBeVisible();
    const page2 = await shop.productCards().locator('.product-title').allTextContents();
    expect(page2.filter((n) => page1.includes(n))).toEqual([]);

    // Client-side: the "2" link in the pager must take the shopper there too.
    await page.goto('/');
    await page.locator('.pagination .page-link').filter({ hasText: /^2$/ }).click();
    await expect(page).toHaveURL(/\/page\/2$/);
  });
});
