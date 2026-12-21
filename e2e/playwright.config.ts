/* Playwright configuration for the Schemarick Studio E2E suite.
 *
 * Traces, screenshots and video are retained on failure (0888) and uploaded by
 * .github/workflows/e2e.yml. Two servers are started: the Vite dev server for
 * interactive specs and the production preview for the offline/service-worker
 * spec (the SW only registers in a production build). */
import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [['github'], ['html', { open: 'never' }], ['list']] : [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' }
  },
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } }
  ],
  webServer: [
    {
      command: 'npm run dev',
      cwd: '..',
      url: 'http://127.0.0.1:3000',
      reuseExistingServer: !isCI,
      timeout: 120_000
    },
    {
      command: 'npm run build && npm run preview -- --host 127.0.0.1',
      cwd: '..',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !isCI,
      timeout: 240_000
    }
  ]
});
