import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT || 4389);
export default defineConfig({
  testDir: 'browser-tests',
  testMatch: '**/*.spec.mjs',
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    browserName: 'chromium',
    channel: process.env.BROWSER_CHANNEL || undefined,
    viewport: { width: 1440, height: 1000 },
    timezoneId: 'Asia/Kolkata',
    screenshot: 'only-on-failure',
  },
  globalSetup: './browser-tests/server.ts',
});
