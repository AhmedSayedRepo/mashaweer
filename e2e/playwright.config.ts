import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  outputDir: '.work/results',
  // One story in order: every step needs what the one before it did.
  workers: 1,
  timeout: 60_000,
  // Screens refresh every 10 seconds when a live update is missed.
  expect: { timeout: 25_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { locale: 'ar-EG', timezoneId: 'Africa/Cairo', screenshot: 'only-on-failure' },
  webServer: [
    { command: 'node serve.mjs', url: 'http://127.0.0.1:4601', reuseExistingServer: false },
    {
      command: 'npx next start -p 4603 -H 127.0.0.1',
      cwd: '../apps/admin',
      url: 'http://127.0.0.1:4603/login',
      reuseExistingServer: false,
      env: { NEXT_PUBLIC_SUPABASE_URL: process.env.API_URL!, NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.PUBLISHABLE_KEY! },
    },
  ],
});
