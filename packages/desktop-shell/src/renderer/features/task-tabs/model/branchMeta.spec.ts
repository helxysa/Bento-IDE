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
      { repositoryPath: 'api', baseBranch: 'main', branchName: 'bento/amb' },
      { repositoryPath: 'web', baseBranch: null, branchName: 'bento/amb' }
    ];
    expect(originOf(tab({ checkouts } as unknown as Partial<TaskTabDto>))).toBe('api: main · web: HEAD');
    expect(startsCollapsed(tab({ checkouts } as unknown as Partial<TaskTabDto>))).toBe(true);
    expect(startsCollapsed(tab({ baseBranch: 'feature/uma-branch-com-nome-bem-grande-demais' }))).toBe(true);
  });
});

describe('branchMeta sem worktree automática', () => {
  it('worktree do create_worktree mostra origem → branch da tarefa', () => {
    const checkouts = [{ repositoryPath: '.', baseBranch: 'main', branchName: 'feat/login', directory: '/p/worktrees/feat-login' }];
    expect(originOf(tab({ isRootTab: true, branchName: null, checkouts }))).toBe('main → feat/login');
  });

  it('aba da pasta mãe sem worktree mostra os repositórios marcados', () => {
    const repositories = [
      { repositoryPath: 'api', baseBranch: 'develop' },
      { repositoryPath: 'web', baseBranch: null }
    ];
    expect(originOf(tab({ isRootTab: true, branchName: null, repositories }))).toBe('api: develop · web: atual');
  });
});
