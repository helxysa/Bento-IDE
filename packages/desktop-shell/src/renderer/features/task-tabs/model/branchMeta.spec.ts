import { type TaskTabDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { originOf, startsCollapsed } from './branchMeta';

function tab(partial: Partial<TaskTabDto>): TaskTabDto {
  return { checkouts: [], isRootTab: false, baseBranch: 'main', branchName: 'bento/aba-2-abc123', ...partial } as unknown as TaskTabDto;
}

describe('branchMeta', () => {
  it('aba comum mostra origem e worktree abertas', () => {
    expect(originOf(tab({}))).toBe('main');
    expect(startsCollapsed(tab({}))).toBe(false);
    expect(originOf(tab({ isRootTab: true, branchName: null }))).toBe('raiz');
  });

  it('várias worktrees ou nome comprido começam recolhidos', () => {
    const checkouts = [
      { repositoryPath: 'api', baseBranch: 'main' },
      { repositoryPath: 'web', baseBranch: null }
    ];
    expect(originOf(tab({ checkouts } as unknown as Partial<TaskTabDto>))).toBe('api: main · web: HEAD');
    expect(startsCollapsed(tab({ checkouts } as unknown as Partial<TaskTabDto>))).toBe(true);
    expect(startsCollapsed(tab({ baseBranch: 'feature/uma-branch-com-nome-bem-grande-demais' }))).toBe(true);
  });
});
