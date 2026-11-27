// Shared settings for the local test environment (used by scripts and by the Playwright tests).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// APP_DIR can point at another checkout of the app (used to re-run the suite against the original code).
export const APP_DIR = process.env.APP_DIR ? path.resolve(process.env.APP_DIR) : path.join(root, 'app');
export const REPORTS_DIR = path.join(root, 'reports');

export const APP_PORT = Number(process.env.APP_PORT || 5055);
export const MONGO_PORT = Number(process.env.MONGO_PORT || 27027);
export const PAYPAL_STUB_PORT = Number(process.env.PAYPAL_STUB_PORT || 5099);

export const BASE_URL = `http://localhost:${APP_PORT}`;
export const MONGO_URI = `mongodb://127.0.0.1:${MONGO_PORT}/proshop`;
export const PAYPAL_STUB_URL = `http://127.0.0.1:${PAYPAL_STUB_PORT}`;

// The secret is only for this throw-away test environment. Tests use it to mint expired tokens.
export const JWT_SECRET = 'proshop-e2e-secret';

/** Environment variables passed to the ProShop backend (same names as the app's .env.example). */
export function appEnv() {
  return {
    ...process.env,
    NODE_ENV: process.env.APP_NODE_ENV || 'production',
    PORT: String(APP_PORT),
    MONGO_URI,
    JWT_SECRET,
    PAGINATION_LIMIT: '8',
    // PAYPAL_CLIENT_ID is intentionally left empty so the browser never loads the real PayPal SDK.
    PAYPAL_CLIENT_ID: '',
    PAYPAL_APP_SECRET: 'stub-secret',
    PAYPAL_API_URL: PAYPAL_STUB_URL,
  };
}
