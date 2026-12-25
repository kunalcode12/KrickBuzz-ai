import { totalmem } from 'node:os';
import { defineConfig } from 'vitest/config';

/** Every test server has its own Postgres in memory, so a small laptop runs fewer at a time. */
const oneForEvery2Gb = Math.floor(totalmem() / 2 ** 31);

export default defineConfig({
  test: {
    env: { NODE_ENV: 'test' },
    globalSetup: 'test/support/global-setup.ts',
    testTimeout: 20_000,
    hookTimeout: 30_000,
    maxWorkers: Math.min(6, Math.max(1, oneForEvery2Gb)),
  },
});
