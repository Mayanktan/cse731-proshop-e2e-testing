// Helpers for session-data tests: crafting, tampering and planting JWT session cookies.
import jwt from 'jsonwebtoken';
import { BrowserContext } from '@playwright/test';
import { JWT_SECRET } from '../../scripts/env.mjs';

const b64url = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');

export function decodePayload(token: string) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
}

/** A token the server itself could have issued, but whose expiry is already in the past. */
export function expiredToken(userId: string) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ userId, iat: now - 3600, exp: now - 60 }, JWT_SECRET);
}

/** A well-formed token signed with a secret the attacker guessed. */
export function tokenSignedWith(secret: string, userId: string) {
  return jwt.sign({ userId }, secret, { expiresIn: '1h' });
}

/** Edits the payload of a genuine token but keeps the original signature. */
export function tamperedToken(token: string, patch: Record<string, unknown>) {
  const [header, , signature] = token.split('.');
  return [header, b64url({ ...decodePayload(token), ...patch }), signature].join('.');
}

/** "alg: none" token: no signature at all. */
export function unsignedToken(userId: string) {
  return [b64url({ alg: 'none', typ: 'JWT' }), b64url({ userId, iat: Math.floor(Date.now() / 1000) }), ''].join('.');
}

/** Puts a session cookie into the browser, exactly as the server would have set it. */
export async function plantSessionCookie(context: BrowserContext, value: string) {
  await context.addCookies([
    { name: 'jwt', value, domain: 'localhost', path: '/', httpOnly: true, secure: true, sameSite: 'Strict' },
  ]);
}
