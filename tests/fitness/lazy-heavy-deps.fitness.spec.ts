import { describe, expect, it } from 'vitest';
import { productionSources } from './fitness-sources';

/** Import estático de valor (não `import type`) do Excalidraw. */
const STATIC_IMPORT = /^import\s+(?!type\b)[^'"]*?['"](@excalidraw\/excalidraw[^'"]*)['"]/gm;

describe('FF-24: Excalidraw só carrega quando o quadro abre', () => {
  it('@excalidraw/excalidraw só entra por import() dinâmico (estático só para tipos e CSS)', () => {
    const violations = productionSources().flatMap((file) =>
      [...file.content.matchAll(STATIC_IMPORT)]
        .map((match) => match[1] ?? '')
        .filter((spec) => !spec.endsWith('.css'))
        .map((spec) => `${file.rel} importa ${spec} de forma estática`)
    );
    expect(violations).toEqual([]);
  });
});
