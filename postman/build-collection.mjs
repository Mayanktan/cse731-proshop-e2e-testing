// Generates the Postman collection (Postman v2.1 format) from readable JavaScript.
// Run: node postman/build-collection.mjs   (writes ProShop-API-bypass.postman_collection.json)
// The collection can be imported into Postman, or run headless with Newman: npm run postman
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Session cookies are Secure, which HTTP clients will not send back over plain http://localhost.
// The scripts therefore keep each session's token in a variable and send it explicitly.
const SAVE_COOKIE = (variable) => `
const setCookie = pm.response.headers.get('Set-Cookie') || '';
const match = setCookie.match(/jwt=([^;]+)/);
pm.test('session cookie issued', () => pm.expect(match, 'jwt cookie').to.not.equal(null));
if (match) pm.collectionVariables.set('${variable}', match[1]);`;

const json = 'pm.response.json()';
const asJson = { mode: 'raw', options: { raw: { language: 'json' } } };

function request(name, method, url, { body, cookie, pre, tests, description }) {
  const header = [{ key: 'Content-Type', value: 'application/json' }];
  if (cookie) header.push({ key: 'Cookie', value: `jwt={{${cookie}}}` });
  const events = [];
  if (pre) events.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: pre.trim().split('\n') } });
  events.push({ listen: 'test', script: { type: 'text/javascript', exec: tests.trim().split('\n') } });
  return {
    name,
    event: events,
    // Each session is sent explicitly via its own Cookie header; the client's shared cookie jar
    // would otherwise leak one user's session into another user's (or a guest's) request.
    protocolProfileBehavior: { disableCookies: true },
    request: {
      method,
      header,
      url: { raw: `{{baseUrl}}${url}`, host: ['{{baseUrl}}'], path: url.split('?')[0].split('/').filter(Boolean), ...(url.includes('?') && { query: url.split('?')[1].split('&').map((kv) => ({ key: kv.split('=')[0], value: kv.split('=')[1] })) }) },
      ...(body !== undefined && { body: { ...asJson, raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2) } }),
      description,
    },
  };
}

const items = [
  {
    name: '1 Setup (admin creates a test product)',
    item: [
      request('Admin login', 'POST', '/api/users/auth', {
        body: { email: '{{adminEmail}}', password: '{{adminPassword}}' },
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('is admin', () => pm.expect(${json}.isAdmin).to.equal(true));${SAVE_COOKIE('adminJwt')}`,
      }),
      request('Admin creates product', 'POST', '/api/products', {
        cookie: 'adminJwt',
        tests: `pm.test('201 Created', () => pm.response.to.have.status(201));
pm.collectionVariables.set('productId', ${json}._id);`,
      }),
      request('Admin sets product details', 'PUT', '/api/products/{{productId}}', {
        cookie: 'adminJwt',
        body: { name: 'Postman Test Product {{$timestamp}}', price: 89.99, description: 'Created by the Postman collection', image: '/images/sample.jpg', brand: 'Postman', category: 'Testing', countInStock: 100 },
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('price saved', () => pm.expect(${json}.price).to.equal(89.99));`,
      }),
    ],
  },
  {
    name: '2 Registration and authentication',
    item: [
      request('Register customer A (with isAdmin=true added)', 'POST', '/api/users', {
        pre: `pm.collectionVariables.set('emailA', 'postman.a.' + Date.now() + '@e2e.test');`,
        body: { name: 'Postman Customer A', email: '{{emailA}}', password: 'Passw0rd!', isAdmin: true },
        description: 'Bypass (parameter level): the extra isAdmin parameter must be ignored.',
        tests: `pm.test('201 Created', () => pm.response.to.have.status(201));
pm.test('isAdmin parameter ignored', () => pm.expect(${json}.isAdmin).to.equal(false));${SAVE_COOKIE('jwtA')}`,
      }),
      request('Register customer B', 'POST', '/api/users', {
        pre: `pm.collectionVariables.set('emailB', 'postman.b.' + Date.now() + '@e2e.test');`,
        body: { name: 'Postman Customer B', email: '{{emailB}}', password: 'Passw0rd!' },
        tests: `pm.test('201 Created', () => pm.response.to.have.status(201));${SAVE_COOKIE('jwtB')}`,
      }),
      request('Register with malformed email', 'POST', '/api/users', {
        body: { name: 'Bad Email', email: 'not-an-email-{{$timestamp}}', password: 'Passw0rd!' },
        description: 'Bypass (value level): the browser blocks this with type=email; the server must too.',
        tests: `pm.test('400 Bad Request', () => pm.response.to.have.status(400));`,
      }),
      request('Login with operator injection', 'POST', '/api/users/auth', {
        body: '{ "email": { "$gt": "" }, "password": { "$gt": "" } }',
        tests: `pm.test('rejected with 400/401, not 500', () => pm.expect(pm.response.code).to.be.oneOf([400, 401]));`,
      }),
      request('Profile of customer A', 'GET', '/api/users/profile', {
        cookie: 'jwtA',
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('right account', () => pm.expect(${json}.email).to.equal(pm.collectionVariables.get('emailA')));`,
      }),
    ],
  },
  {
    name: '3 Orders - bypass tests',
    item: [
      request('Order with negative quantity', 'POST', '/api/orders', {
        cookie: 'jwtA',
        body: { orderItems: [{ _id: '{{productId}}', name: 'x', image: 'x', price: 89.99, qty: -2 }], shippingAddress: { address: '1 Main St', city: 'Bengaluru', postalCode: '560100', country: 'India' }, paymentMethod: 'PayPal' },
        tests: `pm.test('400 Bad Request', () => pm.response.to.have.status(400));`,
      }),
      request('Order with quantity above stock', 'POST', '/api/orders', {
        cookie: 'jwtA',
        body: { orderItems: [{ _id: '{{productId}}', name: 'x', image: 'x', price: 89.99, qty: 101 }], shippingAddress: { address: '1 Main St', city: 'Bengaluru', postalCode: '560100', country: 'India' }, paymentMethod: 'PayPal' },
        tests: `pm.test('400 Bad Request', () => pm.response.to.have.status(400));`,
      }),
      request('Order with tampered price and name', 'POST', '/api/orders', {
        cookie: 'jwtA',
        body: { orderItems: [{ _id: '{{productId}}', name: 'FREE GIFT', image: '/images/evil.jpg', price: 0.01, qty: 2 }], shippingAddress: { address: '1 Main St', city: 'Bengaluru', postalCode: '560100', country: 'India' }, paymentMethod: 'PayPal', totalPrice: 0.01 },
        description: 'Bypass (parameter level): price, name and totals from the client must be ignored.',
        tests: `pm.test('201 Created', () => pm.response.to.have.status(201));
const order = ${json};
pm.test('catalogue price used', () => pm.expect(order.orderItems[0].price).to.equal(89.99));
pm.test('catalogue name used', () => pm.expect(order.orderItems[0].name).to.not.equal('FREE GIFT'));
pm.test('server-side totals (179.98 + 15% tax, free shipping)', () => pm.expect(order.totalPrice).to.equal(206.98));
pm.collectionVariables.set('orderId', order._id);
pm.collectionVariables.set('orderTotal', order.totalPrice.toFixed(2));`,
      }),
      request("Customer B reads customer A's order (IDOR)", 'GET', '/api/orders/{{orderId}}', {
        cookie: 'jwtB',
        tests: `pm.test('not visible to another customer', () => pm.expect(pm.response.code).to.be.oneOf([403, 404]));`,
      }),
      request('Admin marks unpaid order delivered', 'PUT', '/api/orders/{{orderId}}/deliver', {
        cookie: 'adminJwt',
        description: 'Bypass (control-flow level): delivery before payment.',
        tests: `pm.test('400 Bad Request', () => pm.response.to.have.status(400));`,
      }),
      request('Customer A pays (PayPal stub)', 'PUT', '/api/orders/{{orderId}}/pay', {
        cookie: 'jwtA',
        pre: `pm.collectionVariables.set('txnId', 'COMPLETED_' + pm.collectionVariables.get('orderTotal') + '_postman' + Date.now());`,
        body: { id: '{{txnId}}', status: 'COMPLETED', update_time: '2026-01-01T00:00:00Z', payer: { email_address: 'buyer@paypal.test' } },
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('order paid', () => pm.expect(${json}.isPaid).to.equal(true));`,
      }),
      request('Customer A pays the same order again', 'PUT', '/api/orders/{{orderId}}/pay', {
        cookie: 'jwtA',
        body: { id: 'COMPLETED_{{orderTotal}}_again{{$timestamp}}', status: 'COMPLETED', payer: { email_address: 'buyer@paypal.test' } },
        tests: `pm.test('400 Bad Request', () => pm.response.to.have.status(400));`,
      }),
      request('Admin marks paid order delivered', 'PUT', '/api/orders/{{orderId}}/deliver', {
        cookie: 'adminJwt',
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('delivered', () => pm.expect(${json}.isDelivered).to.equal(true));`,
      }),
    ],
  },
  {
    name: '4 Access control and robustness',
    item: [
      request('Customer calls an admin endpoint', 'GET', '/api/users', {
        cookie: 'jwtA',
        tests: `pm.test('403 Forbidden', () => pm.response.to.have.status(403));`,
      }),
      request('Guest uploads a file', 'POST', '/api/upload', {
        tests: `pm.test('401 Unauthorized', () => pm.response.to.have.status(401));`,
      }),
      request('Search with regex characters', 'GET', '/api/products?keyword=(', {
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));`,
      }),
      request('Review rating out of range', 'POST', '/api/products/{{productId}}/reviews', {
        cookie: 'jwtB',
        body: { rating: 100, comment: 'out of range' },
        tests: `pm.test('400 Bad Request', () => pm.response.to.have.status(400));`,
      }),
      request('Logout customer A', 'POST', '/api/users/logout', {
        cookie: 'jwtA',
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));`,
      }),
      request("Replay customer A's cookie after logout", 'GET', '/api/users/profile', {
        cookie: 'jwtA',
        description: 'Bypass (control-flow level): a session captured before logout must be dead.',
        tests: `pm.test('401 Unauthorized', () => pm.response.to.have.status(401));`,
      }),
      request('Cleanup: admin deletes the test product', 'DELETE', '/api/products/{{productId}}', {
        cookie: 'adminJwt',
        tests: `pm.test('200 OK', () => pm.response.to.have.status(200));`,
      }),
    ],
  },
];

const collection = {
  info: {
    name: 'ProShop API - functional and bypass tests',
    description: 'CSE731 project. Run against the local test environment (npm run app:start). Requires the PayPal stub started by that script.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: items,
  variable: [
    { key: 'adminEmail', value: 'admin@email.com' },
    { key: 'adminPassword', value: '123456' },
  ],
};

fs.writeFileSync(path.join(here, 'ProShop-API-bypass.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`);
fs.writeFileSync(
  path.join(here, 'local.postman_environment.json'),
  `${JSON.stringify({ name: 'ProShop local test environment', values: [{ key: 'baseUrl', value: 'http://localhost:5055', enabled: true }] }, null, 2)}\n`,
);
console.log('Postman collection written to postman/');
