import { describe, expect, it } from 'vitest';
import { explorerScope } from './ExplorerScope';

const tab = {
  isRootTab: true,
  workspaceDirectory: '/p/mae',
  repositories: [{ repositoryPath: 'api', baseBranch: null }],
  checkouts: [{ repositoryPath: 'api', directory: '/p/mae/worktrees/x/api', branchName: 'feat/x', baseBranch: null }]
};

describe('explorerScope', () => {
  it('pasta mãe: repositórios marcados, compartilhadas, worktrees da aba e .claude', () => {
    expect(explorerScope(tab, ['docs'])).toEqual(['api', 'docs', 'worktrees/x/api', '.claude']);
  });

  it('no Windows, a barra e a caixa das letras não escondem a worktree', () => {
    const windows = { ...tab, workspaceDirectory: 'C:\\p\\mae', checkouts: [{ repositoryPath: 'api', directory: 'c:\\P\\mae\\worktrees\\x\\api', branchName: 'feat/x', baseBranch: null }] };
    expect(explorerScope(windows, [])).toEqual(['api', 'worktrees/x/api', '.claude']);
  });

  it('mostra tudo sem repositórios marcados ou fora da pasta do projeto', () => {
    expect(explorerScope({ ...tab, repositories: [] }, ['docs'])).toBeNull();
    expect(explorerScope({ ...tab, isRootTab: false }, ['docs'])).toBeNull();
  });
});
