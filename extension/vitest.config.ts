import { defineConfig } from 'vitest/config';

// Two workers at most: the suite also runs on laptops that are in a call at the same time.
export default defineConfig({
  test: { include: ['test/unit/**/*.test.ts'], maxWorkers: 2, environment: 'node' },
});
