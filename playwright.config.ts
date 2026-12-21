import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // The page text the helpers import, through the pages' code (docs/text.md).
  globalSetup: './apps/web/scripts/text-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // Each test signs up and opens the keys (Argon2id, 64 MiB) in the test and
  // in the browser: more at once starves them of CPU and times out.
  workers: 4,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://home.shizuku86.com',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
