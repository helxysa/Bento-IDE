import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ['@bento/core-domain'] })],
    build: {
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, 'src/main/bootstrap/index.ts')
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin({ exclude: ['@bento/core-domain'] })],
    build: {
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, 'src/preload/index.ts'),
          // Preload da view do Theia (aba Navegador). Não compartilha módulos com o index:
          // preload com sandbox não carrega chunks.
          ideView: path.resolve(__dirname, 'src/preload/ideView.ts')
        }
      }
    }
  },
  renderer: {
    plugins: [react()],
    resolve: {
      alias: {
        '@bento/core-domain': path.resolve(__dirname, '../core-domain/src/index.ts')
      }
    }
  }
});
