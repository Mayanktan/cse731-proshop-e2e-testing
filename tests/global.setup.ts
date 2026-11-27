import { test as setup, expect } from '@playwright/test';
import { runSeeder } from '../scripts/seed.mjs';

setup('reset database with ProShop seed data', async ({ request }) => {
  await runSeeder();
  const res = await request.get('/api/products');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.products.map((p: { name: string }) => p.name)).toContain('Airpods Wireless Bluetooth Headphones');
});
