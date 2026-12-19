import { describe, expect, it } from 'vitest';
import { lineHunks } from './lineHunks.js';

describe('lineHunks', () => {
  it('igual: nada a pintar', () => {
    expect(lineHunks('a\nb', 'a\nb')).toEqual([]);
  });

  it('vários trechos no mesmo arquivo: troca, inclusão e remoção', () => {
    const before = ['a', 'b', 'c', 'd', 'e', 'f'].join('\n');
    const after = ['a', 'B', 'c', 'novo', 'd', 'f'].join('\n');
    expect(lineHunks(before, after)).toEqual([
      { start: 1, added: 1, removed: ['b'] },
      { start: 3, added: 1, removed: [] },
      { start: 5, added: 0, removed: ['e'] }
    ]);
  });

  it('arquivo novo: tudo verde', () => {
    expect(lineHunks('', 'x\ny')).toEqual([{ start: 0, added: 2, removed: [] }]);
  });
});
