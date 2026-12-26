import { defineConfig } from '@playwright/test';
import { ADMIN, API_URL, WEB_URL } from './e2e/support/addresses';

/**
 * Plays the real app in Chrome against a real API. Both run on their own ports with a database in
 * memory, so the tests never touch the match you are developing with.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 2 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: WEB_URL, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'phone',
      use: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: 'light',
      },
    },
    {
      name: 'desktop',
      testMatch: /pages\.spec/,
      use: { viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
    },
  ],
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: '../api',
      url: `${API_URL}/api/health`,
      env: {
        NODE_ENV: 'test',
        PORT: new URL(API_URL).port,
        // Four times faster than the real thing, so an over is done in a few seconds.
        BALL_INTERVAL_MS: '600',
        JWT_SECRET: 'only-for-the-end-to-end-tests-0123456789',
        ADMIN_EMAIL: ADMIN.email,
        ADMIN_PASSWORD: ADMIN.password,
      },
    },
    {
      command: `npx next build && npx next start --port ${new URL(WEB_URL).port}`,
      url: WEB_URL,
      timeout: 180_000,
      // The tests answer in place of the GIF library, so any key will do.
      env: { NEXT_PUBLIC_API_URL: API_URL, NEXT_PUBLIC_KLIPY_API_KEY: 'only-for-tests' },
    },
  ],
});
