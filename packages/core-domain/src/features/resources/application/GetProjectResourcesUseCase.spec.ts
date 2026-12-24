import { describe, expect, it } from 'vitest';
import { TaskTab } from '../../task-tabs/domain/TaskTab';
import { TaskTabTitle } from '../../task-tabs/domain/TaskTabTitle';
import { type DiskUsageRequest, type TabProcesses } from '../domain/ResourcePorts';
import { GetProjectResourcesUseCase } from './GetProjectResourcesUseCase';

function tab(id: string, index: number, directory: string): TaskTab {
  const title = TaskTabTitle.create(`Aba ${index}`);
  if (!title.ok) {
    throw new Error('título inválido no teste');
  }
  return TaskTab.create({
    id,
    workspaceId: 'w1',
    projectId: 'p1',
    title: title.value,
    index,
    workspaceDirectory: directory,
    branchName: null,
    isRootTab: index === 1,
    tmuxSessionName: `bento_p_${index}`,
    portOffset: index
  });
}

const tabs = [tab('t1', 1, '/p'), tab('t2', 2, '/p/worktrees/fl-1/')];
const repo = {
  findAll: async () => tabs,
  findByProject: async () => tabs,
  findById: async (id: string) => tabs.find((item) => item.id === id) ?? null,
  save: async () => undefined,
  saveMany: async () => undefined,
  delete: async () => undefined
};

function useCase(diskCalls: DiskUsageRequest[][], memoryCalls: TabProcesses[][], pending = false, tabRepo = repo) {
  return new GetProjectResourcesUseCase({
    tabs: tabRepo,
    inventory: {
      inventory: async () => ({
        projectRoot: '/p',
        environments: [
          { directory: '/p', branchName: 'main', dirty: false, isRoot: true },
          { directory: '/p/worktrees/fl-1', branchName: 'bento/fl-1', dirty: true, isRoot: false },
          { directory: '/p/worktrees/fl-2', branchName: 'bento/fl-2', dirty: false, isRoot: false }
        ]
      })
    },
    disk: {
      sizesOf: async (requests) => {
        diskCalls.push([...requests]);
        return new Map(requests.map((request, at) => [request.directory, pending && at === 2 ? null : (at + 1) * 1000]));
      }
    },
    memory: {
      memoryOfTabs: async (items) => {
        memoryCalls.push([...items]);
        const parts = (total: number) => ({ claude: total - 50, browser: 0, commandTerminals: 50, commandTerminalCount: 3, terminal: 0, total });
        return new Map([['t1', parts(300)], ['t2', parts(200)]]);
      }
    },
    docker: { snapshot: async () => ({ available: false }) },
    directoryExists: async () => true,
    now: () => new Date('2026-12-14T00:00:00Z')
  });
}

describe('GetProjectResourcesUseCase', () => {
  it('junta worktree, aba, disco e RAM; a raiz não conta as worktrees de dentro dela', async () => {
    const diskCalls: DiskUsageRequest[][] = [];
    const memoryCalls: TabProcesses[][] = [];
    const result = await useCase(diskCalls, memoryCalls).execute('t2');

    expect(result.worktrees.map((item) => [item.label, item.tabTitles, item.dirty, item.diskBytes, item.memoryBytes])).toEqual([
      ['.', ['Aba 1'], false, 1000, 300],
      ['worktrees/fl-1', ['Aba 2'], true, 2000, 200],
      ['worktrees/fl-2', [], false, 3000, 0]
    ]);
    expect(result.diskBytes).toBe(6000);
    expect(result.memoryBytes).toBe(500);
    expect(result.docker.available).toBe(false);
    expect(diskCalls[0]?.[0]?.exclude).toEqual(['/p/worktrees/fl-1', '/p/worktrees/fl-2']);
    expect(memoryCalls[0]?.[0]?.tabSessionName).toBe('bento_p_1');
    expect(result.worktrees[0]?.memoryParts).toEqual({ claude: 250, browser: 0, commandTerminals: 50, commandTerminalCount: 3, terminal: 0 });
    expect(result.worktrees[2]?.memoryParts?.commandTerminalCount).toBe(0);
  });

  it('worktree gravada numa aba (create_worktree) tem dona: a tela não a oferece para apagar', async () => {
    const root = tab('t1', 1, '/p');
    root.addCheckouts([{ repositoryPath: '.', directory: '/p/worktrees/fl-2', branchName: 'feat/fl-2', baseBranch: 'main' }]);
    const own = [root, tabs[1] as TaskTab];
    const ownRepo = { ...repo, findByProject: async () => own, findById: async (id: string) => own.find((item) => item.id === id) ?? null };
    const result = await useCase([], [], false, ownRepo).execute('t1');
    expect(result.worktrees.map((item) => [item.label, item.tabTitles, item.memoryBytes])).toEqual([
      ['.', ['Aba 1'], 300],
      ['worktrees/fl-1', ['Aba 2'], 200],
      ['worktrees/fl-2', ['Aba 1'], 0]
    ]);
  });

  it('disco ainda sendo medido deixa o total em aberto', async () => {
    const result = await useCase([], [], true).execute('t1');
    expect(result.diskBytes).toBeNull();
  });

  it('sem medir disco (ferramenta da IA) não chama o du', async () => {
    const diskCalls: DiskUsageRequest[][] = [];
    const result = await useCase(diskCalls, []).execute('t1', { measureDisk: false });
    expect(diskCalls).toEqual([]);
    expect(result.diskBytes).toBeNull();
  });

  it('aba desconhecida é erro', async () => {
    await expect(useCase([], []).execute('nada')).rejects.toThrow('Aba não encontrada.');
  });
});
