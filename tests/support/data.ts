// Test data: seeded accounts/products and generators for unique, isolated test data.

/** Accounts created by ProShop's seeder (app/backend/data/users.js). */
export const SEED_USERS = {
  admin: { name: 'Admin User', email: 'admin@email.com', password: '123456' },
  john: { name: 'John Doe', email: 'john@email.com', password: '123456' },
};

/** Products created by ProShop's seeder (app/backend/data/products.js). Tests never modify these. */
export const SEED_PRODUCTS = {
  airpods: { name: 'Airpods Wireless Bluetooth Headphones', price: 89.99, countInStock: 10 },
  iphone: { name: 'iPhone 13 Pro 256GB Memory', price: 599.99, countInStock: 7 },
  mouse: { name: 'Logitech G-Series Gaming Mouse', price: 49.99, countInStock: 7 },
  echoDot: { name: 'Amazon Echo Dot 3rd Generation', price: 29.99, countInStock: 0 },
};

export const SHIPPING = {
  address: '26/C Hosur Road, Electronics City',
  city: 'Bengaluru',
  postalCode: '560100',
  country: 'India',
};

let counter = 0;
/** Short id that is unique across parallel workers and repeated runs. */
export function uid(prefix = 't') {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}${Date.now().toString(36)}${process.pid.toString(36)}${counter}${rand}`;
}

export type NewUser = { name: string; email: string; password: string };

export function newUser(overrides: Partial<NewUser> = {}): NewUser {
  const id = uid('u');
  return { name: `Tester ${id}`, email: `${id}@e2e.test`, password: 'Passw0rd!', ...overrides };
}

export type ProductFields = {
  name: string;
  price: number;
  description: string;
  image: string;
  brand: string;
  category: string;
  countInStock: number;
};

export function newProduct(overrides: Partial<ProductFields> = {}): ProductFields {
  const id = uid('p');
  return {
    name: `Test Product ${id}`,
    price: 25.5,
    description: 'Product created by the automated test suite',
    image: '/images/sample.jpg',
    brand: 'E2E Brand',
    category: 'Testing',
    countInStock: 5,
    ...overrides,
  };
}

/**
 * Test oracle for the pricing rules stated by the application:
 * items = sum(price x qty); shipping = $0 when items > $100, otherwise $10; tax = 15% of items.
 * All values rounded to 2 decimals the way a shop customer would expect to see them.
 */
export function expectedTotals(items: { price: number; qty: number }[]) {
  const round = (n: number) => Math.round(n * 100) / 100;
  const itemsPrice = round(items.reduce((sum, i) => sum + i.price * i.qty, 0));
  const shippingPrice = itemsPrice > 100 ? 0 : 10;
  const taxPrice = round(0.15 * itemsPrice);
  const totalPrice = round(itemsPrice + shippingPrice + taxPrice);
  return { itemsPrice, shippingPrice, taxPrice, totalPrice };
}

export const money = (n: number) => n.toFixed(2);
