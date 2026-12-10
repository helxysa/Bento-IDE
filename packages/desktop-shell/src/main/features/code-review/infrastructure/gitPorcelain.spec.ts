import { describe, expect, it } from 'vitest';
import { changeTypeOf, isPendingReview, parsePorcelainZ } from './gitPorcelain';

describe('git status --porcelain -z', () => {
  it('caminho com acento e espaço vem cru, sem aspas', () => {
    const entries = parsePorcelainZ(' M relatório mensal.ts\0?? novo/dir/n.ts\0');
    expect(entries.map((entry) => entry.relativePath)).toEqual(['relatório mensal.ts', 'novo/dir/n.ts']);
  });

  it('renomeado: fica o caminho novo e a origem é pulada', () => {
    const entries = parsePorcelainZ('RM novo.ts\0velho.ts\0 D apagado.ts\0');
    expect(entries).toEqual([
      { statusCode: 'RM', relativePath: 'novo.ts' },
      { statusCode: ' D', relativePath: 'apagado.ts' }
    ]);
  });

  it('pendente: mudou no worktree ou não rastreado; só no índice (aceito) sai', () => {
    expect(isPendingReview({ statusCode: ' M', relativePath: 'a' })).toBe(true);
    expect(isPendingReview({ statusCode: '??', relativePath: 'a' })).toBe(true);
    expect(isPendingReview({ statusCode: 'MM', relativePath: 'a' })).toBe(true);
    expect(isPendingReview({ statusCode: 'M ', relativePath: 'a' })).toBe(false);
  });

  it('tipo da mudança', () => {
    expect(changeTypeOf({ statusCode: '??', relativePath: 'a' })).toBe('created');
    expect(changeTypeOf({ statusCode: 'AM', relativePath: 'a' })).toBe('created');
    expect(changeTypeOf({ statusCode: ' D', relativePath: 'a' })).toBe('deleted');
    expect(changeTypeOf({ statusCode: 'MM', relativePath: 'a' })).toBe('modified');
  });
});
