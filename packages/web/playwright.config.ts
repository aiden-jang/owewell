import { defineConfig, devices } from '@playwright/test';
import { API_ORIGIN, API_PORT, AUTH_PORT, PREVIEW_PORT, WEB_PORT } from './e2e/servers';

// Use the real Worker with production migrations, isolated local D1 and a fake Accounts service.
const STATE = '.wrangler/e2e-state';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Browser journeys share one Worker and database.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'list' : [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      command: `node e2e/fake-auth.mjs`,
      env: { FAKE_AUTH_PORT: String(AUTH_PORT) },
      port: AUTH_PORT,
      reuseExistingServer: false,
      stdout: 'ignore',
    },
    {
      command:
        `pnpm exec wrangler d1 migrations apply owewell --local --persist-to ${STATE} && ` +
        `pnpm exec wrangler dev --persist-to ${STATE} ` +
        `--ip 127.0.0.1 --var AUTH_URL:http://127.0.0.1:${AUTH_PORT} --port ${API_PORT}`,
      cwd: '../api',
      // Only the app's health endpoint establishes readiness, not an open socket.
      url: `${API_ORIGIN}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
    },
    {
      command: `pnpm run dev`,
      env: { OWEWELL_E2E_API_PORT: String(API_PORT) },
      port: WEB_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
    },
    {
      command: `pnpm run preview --port ${PREVIEW_PORT} --strictPort`,
      env: { OWEWELL_E2E_API_PORT: String(API_PORT) },
      port: PREVIEW_PORT,
      reuseExistingServer: false,
      stdout: 'ignore',
    },
  ],
});
