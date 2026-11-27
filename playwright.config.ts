import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './scripts/env.mjs';

/**
 * Projects
 *   setup        re-seeds the database with ProShop's own seeder before anything else runs
 *   api          HTTP-level tests (bypass testing, access control, business rules) - browser independent
 *   chromium / firefox / webkit   UI end-to-end tests, the same specs in three engines
 *   destructive  tests that crash the backend on purpose; run as the teardown of `setup` so they
 *                start only after every other project has finished and cannot disturb them
 */
export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['json', { outputFile: 'reports/results.json' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
  },
  webServer: {
    command: 'node scripts/test-env.mjs',
    url: `${BASE_URL}/api/products`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  projects: [
    { name: 'setup', testMatch: /global\.setup\.ts/, teardown: 'destructive' },
    { name: 'api', testDir: './tests/api', testMatch: /.*\.api\.spec\.ts/, dependencies: ['setup'] },
    { name: 'chromium', testDir: './tests/e2e', use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'] },
    { name: 'firefox', testDir: './tests/e2e', use: { ...devices['Desktop Firefox'] }, dependencies: ['setup'] },
    { name: 'webkit', testDir: './tests/e2e', use: { ...devices['Desktop Safari'] }, dependencies: ['setup'] },
    { name: 'destructive', testDir: './tests/destructive', testMatch: /.*\.spec\.ts/ },
  ],
});
