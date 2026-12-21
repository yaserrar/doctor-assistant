import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Tests never touch the dev database: they use their own, emptied before each test (src/test/db.ts).
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/doctor_assistant_test';
process.env.TEST_DATABASE_URL = testDatabaseUrl; // read by src/test/global-setup.ts (main process)

export default defineConfig({
  resolve: {
    alias: {
      '~': path.resolve(import.meta.dirname, 'src'),
      // server-only throws outside a React Server environment
      'server-only': path.resolve(import.meta.dirname, 'src/test/server-only-stub.ts'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    env: { LOG_LEVEL: 'silent', DATABASE_URL: testDatabaseUrl, TEST_DATABASE_URL: testDatabaseUrl, GEMINI_API_KEY: '' },
    globalSetup: ['src/test/global-setup.ts'],
    fileParallelism: false,
  },
});
