import { describe, expect, it } from 'vitest';
import { directoryEndingWith, normalizeRelativeTerm } from './terminalLinkPaths.js';

describe('normalizeRelativeTerm', () => {
  it('tira a barra final e o ./ inicial', () => {
    expect(normalizeRelativeTerm('app/llm/')).toBe('app/llm');
    expect(normalizeRelativeTerm('./app/llm/')).toBe('app/llm');
  });
  it('recusa caminho absoluto, home e ..', () => {
    expect(normalizeRelativeTerm('/etc/')).toBeUndefined();
    expect(normalizeRelativeTerm('~/x/y')).toBeUndefined();
    expect(normalizeRelativeTerm('a/../b')).toBeUndefined();
  });
});

describe('directoryEndingWith', () => {
  it('acha a pasta que termina no trecho', () => {
    expect(directoryEndingWith('/w/backend/app/llm/providers/x.ts', 'app/llm')).toBe('/w/backend/app/llm');
  });
  it('devolve undefined quando não há a pasta', () => {
    expect(directoryEndingWith('/w/backend/app/other/x.ts', 'app/llm')).toBeUndefined();
  });
});
