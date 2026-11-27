// Small helpers for validating request input on the server. The browser's checks can be bypassed
// (see the bypass tests), so every rule the UI enforces is enforced here again.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Case-insensitive comparison for email lookups, so that Jane@x.com and jane@x.com are one account.
export const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

export const isNonEmptyString = (value, max = 1000) =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;

export const isValidEmail = (value) =>
  typeof value === 'string' && value.trim().length <= 254 && EMAIL_RE.test(value.trim());

export const normaliseEmail = (value) => value.trim().toLowerCase();

export const isValidPassword = (value) =>
  typeof value === 'string' && value.length >= 6 && value.length <= 128;

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Accepts 4 or "4" but not 4.5, "4abc", true, [4] or {}. */
export const toWholeNumber = (value) => {
  if (typeof value === 'number') return Number.isInteger(value) ? value : NaN;
  if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) return Number(value);
  return NaN;
};

/** Accepts 12, 12.5 or "12.5" but not "", "abc", null or objects. */
export const toNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return NaN;
};

/** Sends a 400 response by throwing (works inside asyncHandler). */
export function rejectInput(res, message) {
  res.status(400);
  throw new Error(message);
}
