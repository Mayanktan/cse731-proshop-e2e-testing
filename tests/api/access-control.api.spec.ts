// Unauthorized access at the HTTP level (what Postman/curl or a malicious client can do directly).
import { test, expect } from '../support/fixtures';
import { SEED_PRODUCTS } from '../support/data';

const FAKE_ID = '64b000000000000000000000';

test.describe('Access control (API)', { tag: '@security' }, () => {
  test('TC-AC-01 every protected endpoint answers 401 when there is no session', async ({ newApi }) => {
    const guest = await newApi();
    const endpoints: [string, string][] = [
      ['GET', '/api/users/profile'], ['PUT', '/api/users/profile'], ['GET', '/api/users'],
      ['GET', `/api/users/${FAKE_ID}`], ['PUT', `/api/users/${FAKE_ID}`], ['DELETE', `/api/users/${FAKE_ID}`],
      ['GET', '/api/orders/mine'], ['POST', '/api/orders'], ['GET', '/api/orders'], ['GET', `/api/orders/${FAKE_ID}`],
      ['PUT', `/api/orders/${FAKE_ID}/pay`], ['PUT', `/api/orders/${FAKE_ID}/deliver`],
      ['POST', '/api/products'], ['PUT', `/api/products/${FAKE_ID}`], ['DELETE', `/api/products/${FAKE_ID}`],
      ['POST', `/api/products/${FAKE_ID}/reviews`],
    ];
    for (const [method, url] of endpoints) {
      const res = await guest.ctx.fetch(url, { method, data: {} });
      expect.soft(res.status(), `${method} ${url}`).toBe(401);
    }
  });

  test('TC-AC-02 a customer is denied every admin operation and nothing changes', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct({ price: 12 });
    const someone = customer.user!;
    const attempts: [string, string, object?][] = [
      ['GET', '/api/users'], ['GET', '/api/orders'], ['POST', '/api/products'],
      ['PUT', `/api/products/${product._id}`, { name: 'hacked', price: 0 }], ['DELETE', `/api/products/${product._id}`],
      ['PUT', `/api/users/${someone._id}`, { isAdmin: true }], ['GET', `/api/users/${someone._id}`],
    ];
    for (const [method, url, data] of attempts) {
      const res = await customer.ctx.fetch(url, { method, data: data ?? {} });
      expect.soft(res.ok(), `${method} ${url} as customer -> ${res.status()}`).toBe(false);
    }
    expect(await adminApi.product(product._id)).toMatchObject({ name: product.name, price: 12 });
    const me = await (await customer.ctx.get('/api/users/profile')).json();
    expect(me.isAdmin).toBe(false);
  });

  test('TC-AC-03 admin-only endpoints answer 403 Forbidden (not 401) to a signed-in customer', async ({ customer }) => {
    const res = await customer.ctx.get('/api/users');
    expect(res.status()).toBe(403);
  });

  test('TC-AC-04 a customer cannot read another customer\'s order (IDOR)', async ({ customer, newApi, stockedProduct }) => {
    const airpods = stockedProduct;
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const other = await newApi();
    await other.register();
    const res = await other.ctx.get(`/api/orders/${order._id}`);
    expect([403, 404]).toContain(res.status());
    expect(await res.text()).not.toContain(customer.credentials!.email);
  });

  test('TC-AC-05 a customer cannot pay for or mark delivered another customer\'s order', async ({ customer, newApi, stockedProduct }) => {
    const airpods = stockedProduct;
    const order = await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const other = await newApi();
    await other.register();
    expect((await other.ctx.put(`/api/orders/${order._id}/deliver`)).ok()).toBe(false);
    const pay = await other.pay(order._id, order.totalPrice);
    expect([403, 404]).toContain(pay.status());
  });

  test('TC-AC-06 image upload requires an admin session (guest)', async ({ newApi }) => {
    const guest = await newApi();
    const res = await guest.ctx.post('/api/upload', {
      multipart: { image: { name: 'pixel.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') } },
    });
    expect(res.status()).toBe(401);
  });

  test('TC-AC-07 image upload requires an admin session (signed-in customer)', async ({ customer }) => {
    const res = await customer.ctx.post('/api/upload', {
      multipart: { image: { name: 'pixel.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') } },
    });
    expect([401, 403]).toContain(res.status());
  });

  test('TC-AC-08 order list of a customer contains only their own orders', async ({ customer, newApi, stockedProduct }) => {
    const airpods = stockedProduct;
    await customer.placeOrderOk([{ product: airpods, qty: 1 }]);
    const other = await newApi();
    await other.register();
    await other.placeOrderOk([{ product: airpods, qty: 2 }]);
    const mine = await (await customer.ctx.get('/api/orders/mine')).json();
    expect(mine).toHaveLength(1);
    expect(mine.every((o: any) => o.user === customer.user!._id)).toBe(true);
  });

  // Added while fixing (code review of userController.getUsers); confirmed failing on the original code.
  test('TC-AC-09 the admin user list does not expose password hashes', async ({ adminApi }) => {
    const res = await adminApi.ctx.get('/api/users');
    expect(res.status()).toBe(200);
    const users = await res.json();
    expect(users.length).toBeGreaterThan(0);
    for (const u of users) expect.soft(u, `user ${u.email}`).not.toHaveProperty('password');
  });
});

