import { describe, expect, it } from 'vitest';
import { TaskTab } from '../../task-tabs/domain/TaskTab';
import { TaskTabTitle } from '../../task-tabs/domain/TaskTabTitle';
import { type TaskTabRepository } from '../../task-tabs/domain/TaskTabRepository';
import { ReadTabsMemoryUseCase } from './ReadTabsMemoryUseCase';

function tab(id: string, session: string): TaskTab {
  const title = TaskTabTitle.create(id);
  if (!title.ok) {
    throw new Error('título inválido no teste');
  }
  return TaskTab.create({
    id,
    workspaceId: 'w1',
    projectId: 'p1',
    title: title.value,
    index: 1,
    // Duas abas na mesma pasta: a memória vai pelo nome da sessão, nunca pela pasta.
    workspaceDirectory: '/tmp/mesma-pasta',
    branchName: null,
    isRootTab: true,
    tmuxSessionName: session,
    portOffset: 0
  });
}

function repo(tabs: ReadonlyArray<TaskTab>): TaskTabRepository {
  return {
    findAll: async () => tabs,
    findByProject: async () => tabs,
    findById: async () => null,
    save: async () => undefined,
    saveMany: async () => undefined,
    delete: async () => undefined
  };
}

const MB = 1024 * 1024;
const part = (claude: number, terminal: number) => ({ claude, browser: 0, commandTerminals: 0, detached: 0, commandTerminalCount: 0, terminal, total: claude + terminal });

function sources(counter: { reads: number } = { reads: 0 }) {
  return {
    processes: {
      memoryOfTabs: async (tabs: ReadonlyArray<{ tabId: string; tabSessionName: string }>) => {
        counter.reads += 1;
        // Uma chamada para todas as abas, pelo nome tmux de cada uma.
        expect(tabs.map((item) => item.tabSessionName)).toEqual(tabs.map((item) => `bento_${item.tabId.toLowerCase()}`));
        return new Map(tabs.map((item) => [item.tabId, part(500 * MB, 10 * MB)]));
      }
    },
    views: { memoryOfViews: async () => new Map([['A', 400 * MB]]) }
  };
}

describe('ReadTabsMemoryUseCase', () => {
  it('junta as partes de cada aba com a view do Theia; aba sem view fica com null', async () => {
    const useCase = new ReadTabsMemoryUseCase(repo([tab('A', 'bento_a'), tab('B', 'bento_b')]), sources());
    const { tabs } = await useCase.execute();
    expect(tabs.map(({ tabId, view, all }) => ({ tabId, view, all }))).toEqual([
      { tabId: 'A', view: 400 * MB, all: 910 * MB },
      { tabId: 'B', view: null, all: 510 * MB }
    ]);
  });

  it('lê uma vez por janela de cache, e chamadas juntas dividem a mesma leitura', async () => {
    const counter = { reads: 0 };
    let now = 0;
    const useCase = new ReadTabsMemoryUseCase(repo([tab('A', 'bento_a')]), sources(counter), { ttlMs: 10_000, now: () => now });
    await Promise.all([useCase.execute(), useCase.execute()]);
    now = 9_000;
    await useCase.execute();
    expect(counter.reads).toBe(1);
    now = 10_500;
    await useCase.execute();
    expect(counter.reads).toBe(2);
  });

  it('falha ao ler as views não derruba a memória dos processos', async () => {
    const broken = { ...sources(), views: { memoryOfViews: () => Promise.reject(new Error('sem view')) } };
    const { tabs } = await new ReadTabsMemoryUseCase(repo([tab('A', 'bento_a')]), broken).execute();
    expect(tabs[0]).toMatchObject({ view: null, all: 510 * MB });
  });
});
