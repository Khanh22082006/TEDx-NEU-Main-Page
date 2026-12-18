import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E configuration for TEDx NEU 2026 "RẠN" Exhibition & Secure Aporia Registration
 * Pure Chromium projects across Desktop (1920, 1440, 1024), Mobile (390, 375), and Tablet (768).
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.spec\.js/,
  timeout: 45000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    headless: true,
  },
  projects: [
    {
      name: 'desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
      },
    },
    {
      name: 'desktop-1440',
      testMatch: /tier1-.*\.spec\.js/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'desktop-1024',
      testMatch: /tier1-.*\.spec\.js/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1024, height: 768 },
      },
    },
    {
      name: 'mobile-chrome',
      testMatch: /(tier1-|tier4-).*\.spec\.js/,
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: 'mobile-safari',
      testMatch: /tier1-.*\.spec\.js/,
      use: {
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
        viewport: { width: 375, height: 812 },
      },
    },
    {
      name: 'tablet',
      testMatch: /tier1-.*\.spec\.js/,
      use: {
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        viewport: { width: 768, height: 1024 },
      },
    },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/api/notify/challenge',
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      TEDX_ENABLE_TEST_MAILBOX: '1',
      TEDX_REGISTRATIONS_PATH: path.join(os.tmpdir(), 'tedx-e2e-registrations.json'),
    },
    timeout: 120000,
  },
});
