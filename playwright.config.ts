import { defineConfig } from '@playwright/test';
import { PUBLIC_PORT, PUBLIC_URL } from './tests/e2e/support';

/**
 * Automated browser smoke suite (see docs/IMPLEMENTATION_STATUS.md).
 *
 * Runs against the production build served by `astro preview`. Uses the
 * locally installed Google Chrome (`channel: 'chrome'`); no browser download is
 * required.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: PUBLIC_URL,
    channel: 'chrome',
    headless: true,
    launchOptions: {
      args: ['--enable-gpu', '--ignore-gpu-blocklist'],
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run preview -w @ysa/web -- --host 127.0.0.1 --port ${PUBLIC_PORT}`,
    url: PUBLIC_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
