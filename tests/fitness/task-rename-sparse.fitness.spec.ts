import { describe, expect, it } from 'vitest';
import { RenameTaskUseCase, TaskTab, type TaskTabRepository, TaskTabTitle } from '@bento/core-domain';
import { productionSources } from './fitness-sources';

/** Arquivos de produção (sem spec) cujo código casa com o padrão. */
function filesMatching(pattern: RegExp): string[] {
  return productionSources()
    .filter((file) => !/\.spec\.tsx?$/.test(file.rel) && pattern.test(file.content))
    .map((file) => file.rel)
    .sort();
}

function tabInWorktree(): TaskTab {
  const title = TaskTabTitle.create('Login');
  if (!title.ok) {
    throw title.error;
  }
  const checkouts = [{ repositoryPath: '.', directory: '/p/worktrees/login', branchName: 'login', baseBranch: 'main' }];
  return TaskTab.create({ id: 't', workspaceId: 'w', projectId: 'p', title: title.value, index: 1, workspaceDirectory: '/p', branchName: null, isRootTab: false, tmuxSessionName: 'bento_t', portOffset: 0, checkouts });
}

describe('FF-72: renomear tarefa e pastas fora da worktree (R72)', () => {
  it('git branch -m só no adaptador da renomeação; sparse checkout só no SparseCheckout', () => {
    expect(filesMatching(/'branch',\s*'-m'/)).toEqual(['packages/desktop-shell/src/main/features/task-tabs/infrastructure/GitCliBranchRenameAdapter.ts']);
    expect(filesMatching(/'sparse-checkout',\s*'set'|'--no-checkout'/)).toEqual([
      'packages/desktop-shell/src/main/features/task-tabs/infrastructure/GitCliWorktreeAdapter.ts',
      'packages/desktop-shell/src/main/features/task-tabs/infrastructure/SparseCheckout.ts'
    ]);
  });

  it('renomear a tarefa troca nome e branch juntos e nunca a pasta (o Claude retoma por ela)', async () => {
    const tab = tabInWorktree();
    const repo: TaskTabRepository = {
      findAll: async () => [tab],
      findByProject: async () => [tab],
      findById: async () => tab,
      save: async () => undefined,
      saveMany: async () => undefined,
      delete: async () => undefined
    };
    const renamed: string[] = [];
    const useCase = new RenameTaskUseCase(repo, { rename: async (directory, from, to) => void renamed.push(`${directory} ${from}>${to}`) });
    const result = await useCase.execute({ tabId: 't', title: 'Ajuste login' });
    expect(result.ok && [result.value.title, result.value.workspaceDirectory, result.value.checkouts[0]?.directory]).toEqual(['Ajuste login', '/p', '/p/worktrees/login']);
    expect(tab.checkouts[0]?.branchName).toBe('ajuste-login');
    expect(renamed).toEqual(['/p/worktrees/login login>ajuste-login']);
  });

  it('o sparse checkout é desligado por padrão: só entra com skip_folders na create_worktree', () => {
    const callers = filesMatching(/skipFolders:\s*input\.skip_folders/);
    expect(callers).toEqual(['packages/desktop-shell/src/main/features/ide-mcp/application/tools/TabTools.ts']);
  });
});
