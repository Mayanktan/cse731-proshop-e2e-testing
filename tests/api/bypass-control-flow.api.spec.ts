// Bypass testing, CONTROL-FLOW level: requests are sent out of the intended order, repeated,
// replayed after the session ended, or concurrently.
import { test, expect } from '../support/fixtures';
import { ShopApi } from '../support/api';
import { SEED_PRODUCTS } from '../support/data';

test.describe('Bypass testing - control-flow level', { tag: '@bypass' }, () => {
  test('TC-BYP-C-01 session cookie captured before logout no longer works after logout', async ({ customer }) => {
    const cookie = await customer.sessionCookie();
    expect((await customer.logout()).ok()).toBe(true);
    const replay = await ShopApi.create();
    try {
      const res = await replay.ctx.get('/api/users/profile', { headers: { cookie: `jwt=${cookie}` } });
      expect(res.status()).toBe(401);
    } finally {
      await replay.dispose();
    }
  });

  test('TC-BYP-C-02 session of a deleted account is rejected with 401, not a server error', async ({ customer, adminApi }) => {
    expect((await adminApi.ctx.delete(`/api/users/${customer.user!._id}`)).ok()).toBe(true);
    expect((await customer.ctx.get('/api/users/profile')).status()).toBe(401);
    expect((await customer.ctx.get('/api/orders/mine')).status()).toBe(401);
  });

  test('TC-BYP-C-03 an order cannot be marked delivered before it has been paid', async ({ customer, adminApi }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const res = await adminApi.ctx.put(`/api/orders/${order._id}/deliver`);
    expect(res.status()).toBe(400);
    const after = await (await adminApi.ctx.get(`/api/orders/${order._id}`)).json();
    expect(after.isDelivered).toBe(false);
  });

  test('TC-BYP-C-04 payment that PayPal reports as not completed does not mark the order paid', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    await customer.pay(order._id, order.totalPrice, 'PENDING');
    expect((await (await customer.ctx.get(`/api/orders/${order._id}`)).json()).isPaid).toBe(false);
  });

  test('TC-BYP-C-05 payment for the wrong amount does not mark the order paid', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    await customer.pay(order._id, '1.00');
    expect((await (await customer.ctx.get(`/api/orders/${order._id}`)).json()).isPaid).toBe(false);
  });

  test('TC-BYP-C-06 one PayPal transaction cannot pay for two orders', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const first = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const second = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const txn = `COMPLETED_${first.totalPrice}_reuse${Date.now()}`;
    expect((await customer.pay(first._id, first.totalPrice, 'COMPLETED', txn)).status()).toBe(200);
    await customer.pay(second._id, second.totalPrice, 'COMPLETED', txn);
    expect((await (await customer.ctx.get(`/api/orders/${second._id}`)).json()).isPaid).toBe(false);
  });

  test('TC-BYP-C-07 rejected payments are answered with 4xx client errors, not 500', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const pending = await customer.pay(order._id, order.totalPrice, 'PENDING');
    const wrongAmount = await customer.pay(order._id, '1.00');
    expect.soft(pending.status(), 'unverified payment').toBeGreaterThanOrEqual(400);
    expect.soft(pending.status(), 'unverified payment').toBeLessThan(500);
    expect.soft(wrongAmount.status(), 'wrong amount').toBeGreaterThanOrEqual(400);
    expect.soft(wrongAmount.status(), 'wrong amount').toBeLessThan(500);
  });

  test('TC-BYP-C-08 an order that is already paid cannot be paid again', async ({ customer }) => {
    const airpods = await customer.productByName(SEED_PRODUCTS.airpods.name);
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const first = await customer.pay(order._id, order.totalPrice);
    expect(first.status()).toBe(200);
    const paidAt = (await first.json()).paidAt;
    const again = await customer.pay(order._id, order.totalPrice);
    expect(again.status()).toBe(400);
    expect((await (await customer.ctx.get(`/api/orders/${order._id}`)).json()).paidAt).toBe(paidAt);
  });

  test('TC-BYP-C-09 two simultaneous reviews by the same user store only one review', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct();
    const send = () => customer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating: 5, comment: 'race' } });
    await Promise.all([send(), send(), send()]);
    expect((await adminApi.product(product._id)).numReviews).toBe(1);
  });

  test('TC-BYP-C-10 a product deleted by the admin can no longer be reviewed or ordered', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct();
    await adminApi.ctx.delete(`/api/products/${product._id}`);
    expect((await customer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating: 4, comment: 'gone' } })).status()).toBe(404);
    expect((await customer.placeOrder([{ product, qty: 1 }])).status()).toBeGreaterThanOrEqual(400);
    expect((await customer.placeOrder([{ product, qty: 1 }])).status()).toBeLessThan(500);
  });
});
