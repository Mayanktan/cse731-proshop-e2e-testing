// Custom Playwright fixtures shared by all specs.
import { test as base } from '@playwright/test';
import type { Page, Request } from '@playwright/test';
import { Product, ShopApi } from './api';
import { SEED_PRODUCTS, SEED_USERS } from './data';
import { Shop } from '../pages/shop';

type Fixtures = {
  /** Creates extra, independent API sessions (disposed automatically). */
  newApi: () => Promise<ShopApi>;
  /** API session logged in as the seeded admin. */
  adminApi: ShopApi;
  /** A freshly registered customer, with an API session of their own. */
  customer: ShopApi;
  /**
   * A product of this test's own, priced like the seeded AirPods ($89.99) and with plenty of stock.
   * Tests that place orders use it so they never consume the small stock of the shared seed data.
   */
  stockedProduct: Product;
  /** Page objects for the storefront and admin screens of the current page. */
  shop: Shop;
};

export const test = base.extend<Fixtures>({
  newApi: async ({}, use) => {
    const created: ShopApi[] = [];
    await use(async () => {
      const api = await ShopApi.create();
      created.push(api);
      return api;
    });
    await Promise.all(created.map((a) => a.dispose()));
  },

  adminApi: async ({ newApi }, use) => {
    const api = await newApi();
    await api.login(SEED_USERS.admin.email, SEED_USERS.admin.password);
    await use(api);
  },

  customer: async ({ newApi }, use) => {
    const api = await newApi();
    await api.register();
    await use(api);
  },

  stockedProduct: async ({ adminApi }, use) => {
    await use(await adminApi.createProduct({ price: SEED_PRODUCTS.airpods.price, countInStock: 50 }));
  },

  shop: async ({ page }, use) => {
    await use(new Shop(page));
  },
});

export { expect } from '@playwright/test';

/**
 * Logs the browser in without going through the login form (used by tests whose subject is not
 * the login itself). Mirrors what the app does after a successful login: the server sets the
 * HttpOnly `jwt` cookie and the client stores `userInfo` in localStorage.
 */
export async function signIn(page: Page, email: string, password: string) {
  const res = await page.request.post('/api/users/auth', { data: { email, password } });
  if (!res.ok()) throw new Error(`signIn failed for ${email}: ${res.status()}`);
  const userInfo = await res.json();
  await page.goto('/');
  await page.evaluate((u) => localStorage.setItem('userInfo', JSON.stringify(u)), userInfo);
  await page.reload();
  return userInfo;
}

type ApiCall = { method: string; url: string; body: string | null };

/** Records the API calls the page makes, e.g. to prove that client-side validation blocked a request. */
export function recordApiCalls(page: Page) {
  const calls: ApiCall[] = [];
  page.on('request', (req: Request) => {
    if (req.url().includes('/api/')) calls.push({ method: req.method(), url: req.url(), body: req.postData() });
  });
  return calls;
}

/**
 * Captures a complete user session (method, URL and JSON body of every API call), like a logging
 * proxy would, so it can be replayed later. The app's HTTP client sends `Request` objects whose
 * bodies are not exposed to the browser protocol, so the page's fetch() is wrapped to log them.
 */
export async function recordUserSession(page: Page) {
  const calls: ApiCall[] = [];
  await page.exposeFunction('__recordApiCall', (c: ApiCall) => calls.push(c));
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      if (req.url.includes('/api/')) {
        const body = req.method === 'GET' || req.method === 'HEAD' ? null : await req.clone().text();
        await (window as any).__recordApiCall({ method: req.method, url: req.url, body: body || null });
      }
      return originalFetch(req);
    };
  });
  return calls;
}
