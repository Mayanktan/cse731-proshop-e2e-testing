// Business rules checked against the test oracle in support/data.ts (pricing, stock, ratings, accounts).
import { test, expect } from '../support/fixtures';
import { SEED_PRODUCTS, expectedTotals, newUser } from '../support/data';

test.describe('Business rules (API)', { tag: '@workflow' }, () => {
  test('TC-BR-01 multi-item order totals follow the pricing rules (items, 15% tax, shipping)', async ({ customer, adminApi }) => {
    const [a, m] = await Promise.all([
      adminApi.createProduct({ price: SEED_PRODUCTS.airpods.price, countInStock: 20 }),
      adminApi.createProduct({ price: SEED_PRODUCTS.mouse.price, countInStock: 20 }),
    ]);
    const order = await customer.placeOrderOk([{ product: a, qty: 1 }, { product: m, qty: 3 }]);
    expect(order).toMatchObject(expectedTotals([{ price: a.price, qty: 1 }, { price: m.price, qty: 3 }]));
  });

  // Boundary value analysis around the free-shipping threshold ("free shipping over $100").
  for (const [price, shipping] of [[99.99, 10], [100, 10], [100.01, 0]] as const) {
    test(`TC-BR-02 items worth $${price} pay $${shipping} shipping`, async ({ customer, adminApi }) => {
      const product = await adminApi.createProduct({ price });
      const order = await customer.placeOrderOk([{ product, qty: 1 }]);
      expect(order.shippingPrice).toBe(shipping);
      expect(order).toMatchObject(expectedTotals([{ price, qty: 1 }]));
    });
  }

  test('TC-BR-03 placing an order reduces the stock of the products ordered', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct({ countInStock: 5 });
    await customer.placeOrderOk([{ product, qty: 2 }]);
    expect((await adminApi.product(product._id)).countInStock).toBe(3);
  });

  test('TC-BR-04 the last units can be sold, after which the product is out of stock', async ({ customer, adminApi, newApi }) => {
    const product = await adminApi.createProduct({ countInStock: 2 });
    await customer.placeOrderOk([{ product, qty: 2 }]);
    const late = await newApi();
    await late.register();
    expect((await late.placeOrder([{ product, qty: 1 }])).status()).toBe(400);
  });

  test('TC-BR-05 an order whose total is a round amount (e.g. $33.00) can be paid', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct({ price: 20 }); // 20 + 10 shipping + 3 tax = 33.00
    const order = await customer.placeOrderOk([{ product, qty: 1 }]);
    expect(order.totalPrice).toBe(33);
    const res = await customer.pay(order._id, '33.00');
    expect(res.status(), await res.text()).toBe(200);
    expect((await res.json()).isPaid).toBe(true);
  });

  test('TC-BR-06 product rating is the average of its reviews and numReviews counts them', async ({ adminApi, newApi }) => {
    const product = await adminApi.createProduct();
    for (const rating of [5, 4, 2]) {
      const reviewer = await newApi();
      await reviewer.register();
      expect((await reviewer.ctx.post(`/api/products/${product._id}/reviews`, { data: { rating, comment: `rated ${rating}` } })).status()).toBe(201);
    }
    const after = await adminApi.product(product._id);
    expect(after.numReviews).toBe(3);
    expect(after.rating).toBeCloseTo(11 / 3, 5);
  });

  test('TC-BR-07 an email address cannot be registered twice by changing its letter case', async ({ customer, newApi }) => {
    const api = await newApi();
    const res = await api.ctx.post('/api/users', { data: { ...newUser(), email: customer.credentials!.email.toUpperCase() } });
    expect(res.status()).toBe(400);
  });

  test('TC-BR-08 orders keep their item details after the product is deleted', async ({ customer, adminApi }) => {
    const product = await adminApi.createProduct({ price: 15 });
    const order = await customer.placeOrderOk([{ product, qty: 1 }]);
    await adminApi.ctx.delete(`/api/products/${product._id}`);
    const after = await (await customer.ctx.get(`/api/orders/${order._id}`)).json();
    expect(after.orderItems[0]).toMatchObject({ name: product.name, price: 15, qty: 1 });
  });
});
