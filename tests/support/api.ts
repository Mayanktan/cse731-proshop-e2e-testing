// Thin client for ProShop's REST API. Each ShopApi has its own cookie jar, i.e. its own session,
// which lets one test act as several users (customer A, customer B, admin, anonymous attacker).
import { APIRequestContext, APIResponse, expect, request } from '@playwright/test';
import { BASE_URL, PAYPAL_STUB_URL } from '../../scripts/env.mjs';
import { NewUser, ProductFields, SHIPPING, newProduct, newUser, uid } from './data';

export type Product = ProductFields & { _id: string; rating: number; numReviews: number; reviews: any[] };
export type OrderLine = { product: Product; qty: number; overrides?: Record<string, unknown> };

/** Shape the frontend sends for one cart line (see app/frontend/src/slices/cartSlice.js). */
export function cartLine(product: Product, qty: number, overrides: Record<string, unknown> = {}) {
  return {
    _id: product._id,
    name: product.name,
    image: product.image,
    price: product.price,
    countInStock: product.countInStock,
    brand: product.brand,
    category: product.category,
    description: product.description,
    qty,
    ...overrides,
  };
}

export class ShopApi {
  user?: { _id: string; name: string; email: string; isAdmin: boolean };
  credentials?: NewUser;

  constructor(readonly ctx: APIRequestContext) {}

  static async create() {
    return new ShopApi(await request.newContext({ baseURL: BASE_URL }));
  }

  /** The value of the session cookie, e.g. to replay it later. */
  async sessionCookie() {
    const state = await this.ctx.storageState();
    return state.cookies.find((c) => c.name === 'jwt')?.value;
  }

  async register(data: NewUser = newUser()) {
    const res = await this.ctx.post('/api/users', { data });
    expect(res.status(), `register ${data.email}: ${await res.text()}`).toBe(201);
    this.user = await res.json();
    this.credentials = data;
    return this.user!;
  }

  async login(email: string, password: string) {
    const res = await this.ctx.post('/api/users/auth', { data: { email, password } });
    expect(res.status(), `login ${email}`).toBe(200);
    this.user = await res.json();
    this.credentials = { name: this.user!.name, email, password };
    return this.user!;
  }

  logout() {
    return this.ctx.post('/api/users/logout');
  }

  async productByName(name: string): Promise<Product> {
    const res = await this.ctx.get('/api/products', { params: { keyword: name } });
    expect(res.ok()).toBeTruthy();
    const found = (await res.json()).products.find((p: Product) => p.name === name);
    expect(found, `product "${name}" should exist`).toBeTruthy();
    return found;
  }

  async product(id: string): Promise<Product> {
    const res = await this.ctx.get(`/api/products/${id}`);
    expect(res.ok(), `GET product ${id}`).toBeTruthy();
    return res.json();
  }

  /** Admin only: ProShop creates a placeholder product, then the admin edits it. */
  async createProduct(fields: Partial<ProductFields> = {}): Promise<Product> {
    const created = await this.ctx.post('/api/products');
    expect(created.status(), 'admin create product').toBe(201);
    const { _id } = await created.json();
    const data = newProduct(fields);
    const updated = await this.ctx.put(`/api/products/${_id}`, { data });
    expect(updated.ok(), 'admin update product').toBeTruthy();
    return updated.json();
  }

  placeOrder(lines: OrderLine[], extra: Record<string, unknown> = {}): Promise<APIResponse> {
    return this.ctx.post('/api/orders', {
      data: {
        orderItems: lines.map((l) => cartLine(l.product, l.qty, l.overrides)),
        shippingAddress: SHIPPING,
        paymentMethod: 'PayPal',
        ...extra,
      },
    });
  }

  async placeOrderOk(lines: OrderLine[], extra: Record<string, unknown> = {}) {
    const res = await this.placeOrder(lines, extra);
    expect(res.status(), `place order: ${await res.text()}`).toBe(201);
    return res.json();
  }

  /** Pays through the PayPal stub. The transaction id tells the stub what to answer (see scripts/paypal-stub.mjs). */
  pay(orderId: string, amount: string | number, status = 'COMPLETED', txnId = `${status}_${amount}_${uid('txn')}`) {
    return this.ctx.put(`/api/orders/${orderId}/pay`, {
      data: { id: txnId, status, update_time: new Date().toISOString(), payer: { email_address: 'buyer@paypal.test' } },
    });
  }

  dispose() {
    return this.ctx.dispose();
  }
}

/** Number of times the backend process has crashed (recorded by scripts/test-env.mjs). */
export async function backendCrashCount(): Promise<number> {
  const ctx = await request.newContext();
  try {
    const res = await ctx.get(`${PAYPAL_STUB_URL}/__harness/crashes`);
    return (await res.json()).count;
  } finally {
    await ctx.dispose();
  }
}
