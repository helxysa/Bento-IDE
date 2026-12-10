import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@bento/core-domain': path.resolve(__dirname, 'packages/core-domain/src/index.ts')
    }
  },
  test: {
    environment: 'node',
    include: ['packages/**/*.spec.{ts,tsx}', 'tests/fitness/**/*.fitness.spec.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/out/**', 'tests/e2e/**']
  }
});
