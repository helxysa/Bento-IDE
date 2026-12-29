import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // Abrir processo no Windows é bem mais lento, e cada teste abre o app, o Theia e os terminais.
  ...(process.platform === 'win32' ? { timeout: 120_000, expect: { timeout: 20_000 } } : { timeout: 45_000 }),
  retries: 0,
  workers: 1,
  reporter: [['list']]
});
