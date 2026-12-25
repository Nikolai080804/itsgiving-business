import { defineConfig } from 'vitest/config';

// Two workers at most: the suite also runs on laptops that are in a call at the same time.
export default defineConfig({
  // Speech is on hold in normal builds. Its tests keep running, see src/shared/features.ts.
  define: { __SPEECH__: 'true' },
  test: { include: ['test/unit/**/*.test.ts'], maxWorkers: 2, environment: 'node' },
});
