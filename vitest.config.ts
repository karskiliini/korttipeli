import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['engine/test/**/*.test.ts', 'server/test/**/*.test.ts', 'shared/protocol/test/**/*.test.ts', 'web/test/**/*.test.{ts,tsx}'],
    setupFiles: ['vitest.setup.ts', 'web/test/setup.ts'],
    // Kevyt oletus: kannettavalla ajettaessa ei varata kaikkia ytimiä.
    maxWorkers: 2,
    minWorkers: 1,
    // Satunnaispelitestit vievät kuormitetulla koneella (esim. Xcode käynnissä) yli 5 s:n oletuksen.
    testTimeout: 30000,
  },
});
