import { defineConfig } from '@playwright/test';

const port = Number(process.env.PORT || 4173);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  workers: 2,
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: process.env.PLAYWRIGHT_PRODUCTION ? 'npm start' : 'npm run dev -- --host 127.0.0.1',
    env: { PORT: String(port) },
    port,
  },
});
