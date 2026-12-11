import { describe, expect, it } from 'vitest';
import { PYTHON_SNIPPETS } from './pythonSnippets.js';
import { TYPESCRIPT_SNIPPETS } from './typescriptSnippets.js';
import { VUE_SNIPPETS } from './vueSnippets.js';

const ALL = { vue: VUE_SNIPPETS, typescript: TYPESCRIPT_SNIPPETS, python: PYTHON_SNIPPETS };

describe('snippets de TypeScript e Python', () => {
  it('prefixos únicos em cada linguagem', () => {
    for (const snippets of Object.values(ALL)) {
      const prefixes = snippets.map((snippet) => snippet.prefix);
      expect(new Set(prefixes).size).toBe(prefixes.length);
    }
  });

  it('TS no estilo dos projetos: aspas simples e sem ponto e vírgula no fim', () => {
    const lines = TYPESCRIPT_SNIPPETS.flatMap((snippet) => snippet.body);
    expect(lines.some((line) => line.trimEnd().endsWith(';'))).toBe(false);
    expect(lines.some((line) => line.includes('"'))).toBe(false);
  });

  it('Python indentado com 4 espaços', () => {
    const indented = PYTHON_SNIPPETS.flatMap((snippet) => snippet.body).filter((line) => /^\s+\S/.test(line));
    expect(indented.every((line) => (line.length - line.trimStart().length) % 4 === 0)).toBe(true);
  });

  it('cobre o que mais se repete nos projetos', () => {
    expect(TYPESCRIPT_SNIPPETS.map((s) => s.prefix)).toEqual(expect.arrayContaining(['composable', 'service', 'describe', 'zod', 'pwtest']));
    expect(PYTHON_SNIPPETS.map((s) => s.prefix)).toEqual(expect.arrayContaining(['dserializer', 'dviewset', 'dtest', 'dfixture']));
  });

  it('todo ${...} é placeholder numerado; template string do JS vem escapada (\\${)', () => {
    for (const snippets of Object.values(ALL)) {
      const text = snippets.flatMap((snippet) => snippet.body).join('\n');
      expect(text.match(/(?<!\\)\$\{(?!\d)/g)).toBeNull();
    }
  });
});
