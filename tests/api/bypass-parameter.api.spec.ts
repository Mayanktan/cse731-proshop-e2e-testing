// Bypass testing, PARAMETER level: parameters are added, removed or swapped compared with what the
// UI sends (hidden/derived fields, privilege flags, ids of other records).
import { test, expect } from '../support/fixtures';
import { SEED_PRODUCTS, SEED_USERS, SHIPPING, expectedTotals, newUser } from '../support/data';
import { cartLine } from '../support/api';

test.describe('Bypass testing - parameter level', { tag: '@bypass' }, () => {
  test('TC-BYP-P-01 item price sent by the client is ignored; the catalogue price is charged', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 2, overrides: { price: 0.01 } }]);
    expect(order.orderItems[0].price).toBe(SEED_PRODUCTS.airpods.price);
    expect(order.totalPrice).toBe(expectedTotals([{ price: SEED_PRODUCTS.airpods.price, qty: 2 }]).totalPrice);
  });

  test('TC-BYP-P-02 order totals sent by the client are ignored', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }], { itemsPrice: 1, taxPrice: 0, shippingPrice: 0, totalPrice: 1 });
    expect(order).toMatchObject(expectedTotals([{ price: SEED_PRODUCTS.airpods.price, qty: 1 }]));
  });

  test('TC-BYP-P-03 item name and image sent by the client are ignored; catalogue values are stored', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1, overrides: { name: 'FREE GIFT - do not charge', image: '/images/evil.jpg' } }]);
    expect(order.orderItems[0]).toMatchObject({ name: airpods.name, image: airpods.image });
  });

  test('TC-BYP-P-04 isAdmin=true added to the registration request is ignored', async ({ newApi }) => {
    const api = await newApi();
    const res = await api.ctx.post('/api/users', { data: { ...newUser(), isAdmin: true } });
    expect(res.status()).toBe(201);
    expect((await res.json()).isAdmin).toBe(false);
    expect((await api.ctx.get('/api/users')).ok()).toBe(false);
  });

  test('TC-BYP-P-05 isAdmin=true added to a profile update is ignored', async ({ customer }) => {
    const res = await customer.ctx.put('/api/users/profile', { data: { isAdmin: true } });
    expect((await res.json()).isAdmin).toBe(false);
    expect((await customer.ctx.get('/api/users')).ok()).toBe(false);
  });

  test('TC-BYP-P-06 a "user" field in the order body cannot place an order on someone else\'s account', async ({ customer, newApi }) => {
    const victim = await newApi();
    await victim.register();
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }], { user: victim.user!._id });
    expect(order.user).toBe(customer.user!._id);
    expect(await (await victim.ctx.get('/api/orders/mine')).json()).toHaveLength(0);
  });

  test('TC-BYP-P-07 review body cannot choose the reviewer name or user', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct();
    await customer.ctx.post(`/api/products/${product._id}/reviews`, {
      data: { rating: 5, comment: 'spoof', name: 'Admin User', user: adminApi.user!._id },
    });
    const review = (await adminApi.product(product._id)).reviews[0];
    expect(review).toMatchObject({ name: customer.user!.name, user: customer.user!._id });
  });

  test('TC-BYP-P-08 product that does not exist in the order gets 400/404, not a server error', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const res = await customer.placeOrder([{ product: { ...airpods, _id: '64b000000000000000000000' }, qty: 1 }]);
    expect([400, 404]).toContain(res.status());
  });

  test('TC-BYP-P-09 order without the orderItems parameter gets 400', async ({ customer }) => {
    const res = await customer.ctx.post('/api/orders', { data: { shippingAddress: SHIPPING, paymentMethod: 'PayPal' } });
    expect(res.status()).toBe(400);
  });

  test('TC-BYP-P-10 order without the shippingAddress parameter gets 400 with a readable message', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const res = await customer.ctx.post('/api/orders', { data: { orderItems: [cartLine(airpods, 1)], paymentMethod: 'PayPal' } });
    expect(res.status()).toBe(400);
    expect(await res.text()).not.toMatch(/validation failed|Path `/);
  });

  test('TC-BYP-P-11 payment method the UI does not offer is rejected', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const res = await customer.placeOrder([{ product: airpods, qty: 1 }], { paymentMethod: 'CashOnDelivery' });
    expect(res.status()).toBe(400);
  });

  test('TC-BYP-P-12 malformed order id in the URL gets 400/404, not a server error', async ({ customer }) => {
    const res = await customer.ctx.get('/api/orders/not-an-id');
    expect([400, 404]).toContain(res.status());
  });

  test('TC-BYP-P-13 admin user update that omits isAdmin does not silently demote an admin', async ({ adminApi, newApi }) => {
    const other = await newApi();
    const u = await other.register();
    expect((await adminApi.ctx.put(`/api/users/${u._id}`, { data: { isAdmin: true } })).ok()).toBe(true);
    const res = await adminApi.ctx.put(`/api/users/${u._id}`, { data: { name: 'Renamed Admin' } });
    expect((await res.json()).isAdmin).toBe(true);
  });

  test('TC-BYP-P-14 admin product update cannot overwrite rating or review counts', async ({ adminApi }) => {
    const product = await adminApi.createProduct();
    await adminApi.ctx.put(`/api/products/${product._id}`, { data: { ...product, rating: 5, numReviews: 999 } });
    expect(await adminApi.product(product._id)).toMatchObject({ rating: 0, numReviews: 0 });
  });

  test('TC-BYP-P-15 seeded admin cannot be deleted through the API', async ({ adminApi }) => {
    const res = await adminApi.ctx.delete(`/api/users/${adminApi.user!._id}`);
    expect(res.status()).toBe(400);
    expect((await adminApi.ctx.post('/api/users/auth', { data: SEED_USERS.admin })).ok()).toBe(true);
  });
});
