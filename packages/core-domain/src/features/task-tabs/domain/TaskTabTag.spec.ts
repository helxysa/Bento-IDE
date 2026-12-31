import { describe, expect, it } from 'vitest';
import { cleanTabTag, splitTaggedTitle, taggedName } from './TaskTabTag';

describe('tag da aba', () => {
  it('limpa espaços, colchetes e dois-pontos; recusa vazia ou longa', () => {
    expect(cleanTabTag(' [Feat]: ')).toBe('Feat');
    expect(cleanTabTag('  ')).toBeNull();
    expect(cleanTabTag('a'.repeat(13))).toBeNull();
    expect(cleanTabTag('a'.repeat(12))).toBe('a'.repeat(12));
  });

  it('separa o prefixo cadastrado, na grafia do catálogo', () => {
    const catalog = ['feat', 'improv'];
    expect(splitTaggedTitle('feat: x', catalog)).toEqual({ tag: 'feat', title: 'x' });
    expect(splitTaggedTitle('[improv] x y', catalog)).toEqual({ tag: 'improv', title: 'x y' });
    expect(splitTaggedTitle('FEAT:x', catalog)).toEqual({ tag: 'feat', title: 'x' });
    expect(splitTaggedTitle('feat:', catalog)).toEqual({ tag: 'feat', title: '' });
    expect(splitTaggedTitle('foo: x', catalog)).toEqual({ tag: null, title: 'foo: x' });
    expect(splitTaggedTitle('feature x', catalog)).toEqual({ tag: null, title: 'feature x' });
  });

  it('monta o nome com a tag, para a branch', () => {
    expect(taggedName('feat', 'x')).toBe('feat: x');
    expect(taggedName(undefined, 'x')).toBe('x');
  });
});
