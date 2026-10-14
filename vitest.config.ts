import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['engine/test/**/*.test.ts', 'server/test/**/*.test.ts', 'shared/protocol/test/**/*.test.ts', 'web/test/**/*.test.{ts,tsx}'],
    setupFiles: ['web/test/setup.ts'],
    // Kevyt oletus: kannettavalla ajettaessa ei varata kaikkia ytimiä.
    maxWorkers: 2,
    minWorkers: 1,
  },
});
