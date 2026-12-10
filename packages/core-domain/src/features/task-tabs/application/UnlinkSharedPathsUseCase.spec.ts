import { describe, expect, it } from 'vitest';
import { TaskTab, type TaskTabSnapshot } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type WorktreeGateway } from '../domain/WorktreeGateway';
import { UnlinkSharedPathsUseCase } from './UnlinkSharedPathsUseCase';

function snapshot(id: string, isRootTab: boolean): TaskTabSnapshot {
  return {
    id,
    workspaceId: 'ws-1',
    projectId: 'proj-1',
    title: `Aba ${id}`,
    index: 1,
    status: 'active',
    workspaceDirectory: isRootTab ? '/home/dev/projeto' : `/tmp/wt/${id}`,
    branchName: isRootTab ? null : `bento/${id}`,
    baseBranch: null,
    isRootTab,
    tmuxSessionName: `bento-${id}`,
    portOffset: 0,
    createdAt: '2026-01-01T00:00:00.000Z'
  };
}

function tabOf(id: string, isRootTab: boolean): TaskTab {
  const result = TaskTab.rehydrate(snapshot(id, isRootTab));
  if (!result.ok) {
    throw result.error;
  }
  return result.value;
}

function createHarness(tabs: ReadonlyArray<TaskTab>, removed = 0) {
  const calls: Array<{ root: string; dirs: ReadonlyArray<string>; paths: ReadonlyArray<string> }> = [];
  const repository = {
    findByProject: async () => tabs
  } as unknown as TaskTabRepository;
  const gateway = {
    unlinkSharedPaths: async (root: string, dirs: ReadonlyArray<string>, paths: ReadonlyArray<string>) => {
      calls.push({ root, dirs, paths });
      return removed;
    }
  } as unknown as WorktreeGateway;
  return { calls, useCase: new UnlinkSharedPathsUseCase(repository, gateway) };
}

const base = { projectId: 'proj-1', projectRootPath: '/home/dev/projeto' };

describe('UnlinkSharedPathsUseCase', () => {
  it('sem caminhos, não chama o gateway e devolve 0', async () => {
    const h = createHarness([tabOf('a', false)]);
    const output = await h.useCase.execute({ ...base, paths: [] });
    expect(output).toEqual({ removedLinks: 0 });
    expect(h.calls).toHaveLength(0);
  });

  it('desfaz os links só nas worktrees, nunca na aba raiz', async () => {
    const h = createHarness([tabOf('root', true), tabOf('b', false), tabOf('c', false)], 2);
    const output = await h.useCase.execute({ ...base, paths: ['node_modules'] });
    expect(output).toEqual({ removedLinks: 2 });
    expect(h.calls).toEqual([
      { root: '/home/dev/projeto', dirs: ['/tmp/wt/b', '/tmp/wt/c'], paths: ['node_modules'] }
    ]);
  });
});
