import { describe, expect, it } from 'vitest';
import { VUE_SNIPPETS } from './vueSnippets.js';

describe('snippets de .vue', () => {
  it('prefixos únicos, todos começando com v', () => {
    const prefixes = VUE_SNIPPETS.map((snippet) => snippet.prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    expect(prefixes.every((prefix) => /^v[a-z-]+$/.test(prefix))).toBe(true);
  });

  it('vbase segue o estilo dos projetos: template primeiro, script setup com TS, sem ponto e vírgula', () => {
    const body = VUE_SNIPPETS.find((snippet) => snippet.prefix === 'vbase')?.body ?? [];
    expect(body[0]).toBe('<template>');
    expect(body).toContain('<script setup lang="ts">');
    const scripts = VUE_SNIPPETS.flatMap((snippet) => snippet.body).filter((line) => /^\s*const /.test(line));
    expect(scripts.some((line) => line.trimEnd().endsWith(';'))).toBe(false);
  });

  it('placeholders bem formados (chaves balanceadas)', () => {
    for (const snippet of VUE_SNIPPETS) {
      const text = snippet.body.join('\n');
      expect((text.match(/\$\{/g) ?? []).length).toBeLessThanOrEqual((text.match(/\}/g) ?? []).length);
    }
  });
});
