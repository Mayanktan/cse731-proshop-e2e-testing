// Bypass testing, VALUE level: values the UI would never send (outside select options, failing
// HTML5 constraints, wrong types) are sent straight to the server, which must reject them.
import { test, expect } from '../support/fixtures';
import { SEED_PRODUCTS, SHIPPING, newUser } from '../support/data';

test.describe('Bypass testing - value level', { tag: '@bypass' }, () => {
  // The quantity <select> only offers 1..countInStock.
  for (const qty of [0, -3, 1.5, 'two'] as const) {
    test(`TC-BYP-V-01 order quantity ${JSON.stringify(qty)} is rejected`, async ({ customer, stockedProduct }) => {
      const airpods = stockedProduct;
      const res = await customer.placeOrder([{ product: airpods, qty: qty as number }]);
      expect(res.status()).toBe(400);
    });
  }

  test('TC-BYP-V-02 order quantity above the stock on hand is rejected', async ({ customer, stockedProduct }) => {
    const airpods = stockedProduct;
    const res = await customer.placeOrder([{ product: airpods, qty: airpods.countInStock + 1 }]);
    expect(res.status()).toBe(400);
  });

  // The rating <select> only offers 1..5.
  for (const rating of [0, 6, 100, -2]) {
    test(`TC-BYP-V-03 review rating ${rating} is rejected and the product rating stays within 0-5`, async ({ customer, adminApi }) => {
      const product = await adminApi.createProduct();
      const res = await customer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating, comment: 'bypass' } });
      expect(res.status()).toBe(400);
      const after = await adminApi.product(product._id);
      expect(after.rating).toBeGreaterThanOrEqual(0);
      expect(after.rating).toBeLessThanOrEqual(5);
    });
  }

  test('TC-BYP-V-04 non-numeric review rating gets 400, not a server error', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct();
    const res = await customer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating: 'excellent', comment: 'x' } });
    expect(res.status()).toBe(400);
  });

  test('TC-BYP-V-05 review without a comment gets 400, not a server error', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct();
    const res = await customer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating: 4 } });
    expect(res.status()).toBe(400);
  });

  // {n} is replaced by a unique number placed so that the address stays malformed (and a
  // repeated run cannot pass merely because the address is "already registered").
  for (const email of ['plainaddress{n}', 'a{n}@b', '@missing-local{n}.com', 'spaces in{n}@mail.com']) {
    test(`TC-BYP-V-06 registration with malformed email "${email.replace('{n}', '')}" is rejected`, async ({ newApi }) => {
      const api = await newApi();
      const res = await api.ctx.post('/api/users', { data: { ...newUser(), email: email.replace('{n}', String(Date.now())) } });
      expect(res.status()).toBe(400);
    });
  }

  test('TC-BYP-V-07 registration with missing name or password gets 400 with a readable message', async ({ newApi }) => {
    const api = await newApi();
    for (const missing of ['name', 'password'] as const) {
      const data: Record<string, string> = { ...newUser() };
      delete data[missing];
      const res = await api.ctx.post('/api/users', { data });
      expect.soft(res.status(), `without ${missing}`).toBe(400);
      expect.soft(await res.text(), `without ${missing}`).not.toMatch(/validation failed|Path `/);
    }
  });

  test('TC-BYP-V-08 admin product update with negative price or stock is rejected', async ({ adminApi }) => {
    const product = await adminApi.createProduct({ price: 10, countInStock: 3 });
    const res = await adminApi.ctx.put(`/api/products/${product._id}`, { data: { ...product, price: -50, countInStock: -2 } });
    expect(res.status()).toBe(400);
    expect(await adminApi.product(product._id)).toMatchObject({ price: 10, countInStock: 3 });
  });

  test('TC-BYP-V-09 admin product update with a non-numeric price gets 400, not a server error', async ({ adminApi }) => {
    const product = await adminApi.createProduct();
    const res = await adminApi.ctx.put(`/api/products/${product._id}`, { data: { ...product, price: 'ten dollars' } });
    expect(res.status()).toBe(400);
  });

  for (const keyword of ['(', '[a-', '*', '\\']) {
    test(`TC-BYP-V-10 product search for "${keyword}" is handled safely`, async ({ newApi }) => {
      const api = await newApi();
      const res = await api.ctx.get('/api/products', { params: { keyword } });
      expect(res.status()).toBe(200);
    });
  }

  test('TC-BYP-V-11 negative page number is handled without a server error', async ({ newApi }) => {
    const api = await newApi();
    const res = await api.ctx.get('/api/products', { params: { pageNumber: -1 } });
    expect(res.status()).toBeLessThan(500);
  });

  test('TC-BYP-V-12 operator objects in login fields ({"$gt": ""}) are rejected cleanly (NoSQL injection)', async ({ newApi }) => {
    const api = await newApi();
    for (const data of [
      { email: { $gt: '' }, password: '123456' },
      { email: { $gt: '' }, password: { $gt: '' } },
      { email: 'admin@email.com', password: { $ne: null } },
    ]) {
      const res = await api.ctx.post('/api/users/auth', { data });
      expect.soft([400, 401], JSON.stringify(data)).toContain(res.status());
    }
  });

  test('TC-BYP-V-13 shipping address made of blank strings is rejected', async ({ customer, stockedProduct }) => {
    const airpods = stockedProduct;
    const res = await customer.placeOrder([{ product: airpods, qty: 1 }], {
      shippingAddress: { address: '  ', city: ' ', postalCode: ' ', country: ' ' },
    });
    expect(res.status()).toBe(400);
  });

  test('TC-BYP-V-14 valid boundary values are accepted (quantity = stock, rating 1 and 5)', async ({ customer, adminApi, newApi }) => {
    const product = await adminApi.createProduct({ countInStock: 3 });
    expect((await customer.placeOrder([{ product, qty: 3 }], { shippingAddress: SHIPPING })).status()).toBe(201);
    expect((await customer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating: 1, comment: 'min' } })).status()).toBe(201);
    const second = await newApi();
    await second.register();
    expect((await second.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating: 5, comment: 'max' } })).status()).toBe(201);
    expect((await adminApi.product(product._id)).rating).toBe(3);
  });
});
