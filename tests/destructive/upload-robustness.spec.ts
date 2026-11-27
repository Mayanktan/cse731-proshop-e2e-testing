// Runs last (as the teardown of the `setup` project), because on the original app this request
// crashes the backend process. The harness restarts the backend and counts crashes.
import { test, expect } from '@playwright/test';
import { backendCrashCount } from '../support/api';

test('TC-DES-01 upload request without a file is rejected with 400 and the server keeps running', { tag: '@security' }, async ({ request }) => {
  const crashesBefore = await backendCrashCount();
  const res = await request
    .post('/api/upload', { multipart: { note: 'no image attached' } })
    .catch((e: Error) => ({ status: () => 0, error: e.message }));
  await new Promise((r) => setTimeout(r, 1500));

  expect(await backendCrashCount(), 'backend process crashed').toBe(crashesBefore);
  expect([400, 401]).toContain(res.status());
});
