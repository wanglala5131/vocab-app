import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // All e2e files share one test database and clear it in beforeEach,
    // so they must not run at the same time.
    fileParallelism: false,
  },
});
