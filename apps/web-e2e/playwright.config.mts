import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright runs only inside the stack that `nx run web-e2e:e2e-fullstack` creates per run; that
 * target passes the stack's address in. Chromium only, with desktop and mobile emulation.
 */
const baseURL = process.env['SHELVIO_E2E_BASE_URL'];
if (!baseURL) throw new Error('Run the e2e tests with `nx run web-e2e:e2e-fullstack`.');

const output = '../../dist/.playwright/apps/web-e2e';
const ci = Boolean(process.env['CI']);

export default defineConfig({
  testDir: './src',
  outputDir: `${output}/test-output`,
  fullyParallel: true,
  forbidOnly: ci,
  workers: ci ? 2 : undefined,
  reporter: [['list'], ['html', { outputFolder: `${output}/playwright-report`, open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'] } },
  ],
});
