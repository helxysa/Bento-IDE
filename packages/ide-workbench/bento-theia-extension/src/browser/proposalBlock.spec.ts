import { describe, expect, it } from 'vitest';
import { changedBlock } from './proposalBlock.js';

describe('changedBlock', () => {
  it('troca de uma linha', () => {
    expect(changedBlock('a\nb\nc', 'a\nB\nc')).toEqual({ start: 1, removed: 1, added: ['B'] });
  });
  it('inserção pura', () => {
    expect(changedBlock('a\nc', 'a\nb\nc')).toEqual({ start: 1, removed: 0, added: ['b'] });
  });
  it('remoção pura', () => {
    expect(changedBlock('a\nb\nc', 'a\nc')).toEqual({ start: 1, removed: 1, added: [] });
  });
});
