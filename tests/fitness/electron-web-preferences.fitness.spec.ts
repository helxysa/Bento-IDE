import { describe, expect, it } from 'vitest';
import { productionSources } from './fitness-sources';

/** Bloco `webPreferences: { ... }` de cada janela/view criada no main. */
const WEB_PREFERENCES = /webPreferences:\s*\{([^}]*)\}/g;

function preferenceBlocks(): Array<{ readonly rel: string; readonly body: string }> {
  return productionSources()
    .filter((file) => file.rel.includes('/src/main/'))
    .flatMap((file) => [...file.content.matchAll(WEB_PREFERENCES)].map((match) => ({ rel: file.rel, body: match[1] ?? '' })));
}

describe('FF-25: janelas e views do Electron isoladas', () => {
  it('toda webPreferences tem contextIsolation, sandbox e nodeIntegration desligado', () => {
    const blocks = preferenceBlocks();
    expect(blocks.length).toBeGreaterThan(0);
    const violations = blocks
      .filter(({ body }) => !/contextIsolation:\s*true/.test(body) || !/nodeIntegration:\s*false/.test(body) || !/sandbox:\s*true/.test(body))
      .map(({ rel }) => rel);
    expect(violations).toEqual([]);
  });

  it('plugins (visualizador de PDF do Chromium) só na view do Theia; webviewTag nunca', () => {
    const blocks = preferenceBlocks();
    const plugins = blocks.filter(({ body }) => /plugins:\s*true/.test(body)).map(({ rel }) => rel);
    expect(plugins.every((rel) => rel.endsWith('ideWebContentsView.ts'))).toBe(true);
    expect(blocks.filter(({ body }) => /webviewTag:\s*true/.test(body))).toEqual([]);
  });
});
