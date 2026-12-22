import { defineConfig } from '@playwright/test';

/** One browser at a time: every test runs the real models. Build first: npm run e2e does both. */
export default defineConfig({
  testDir: 'test/e2e',
  outputDir: 'test-results',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
});
