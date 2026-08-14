import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['test/**/*spec.ts'],
    hookTimeout: 120000,
    testTimeout: 120000
  }
});
