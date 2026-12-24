import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.STUDIO_URL ?? 'http://127.0.0.1:5173';

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: process.env.STUDIO_URL
    ? undefined
    : {
        command: 'pnpm dev --port 5173 --strictPort',
        url: baseURL,
        reuseExistingServer: true,
      },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'phone-chromium',
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 320, height: 568 },
      },
    },
    {
      name: 'phone-webkit',
      use: { ...devices['iPhone SE'], viewport: { width: 320, height: 568 } },
    },
  ],
});
