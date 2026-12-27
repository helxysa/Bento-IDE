import { describe, expect, it } from 'vitest';
import { LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type ExistingWorktreeFinder, type WorktreeGateway } from '../domain/WorktreeGateway';
import { CloseTaskTabUseCase } from './CloseTaskTabUseCase';
import { OpenTaskTabUseCase } from './OpenTaskTabUseCase';

const ROOT = '/home/dev/projeto';
const WORKTREE = '/home/dev/worktrees/fix-login';

function harness() {
  const tabs = new Map<string, TaskTab>();
  const repo: TaskTabRepository = {
    findAll: async () => [...tabs.values()],
    findById: async (id) => tabs.get(id) ?? null,
    findByProject: async (projectId) => [...tabs.values()].filter((tab) => tab.projectId === projectId),
    update: async (change) => {
      const all = [...tabs.values()];
      const result = change(all);
      all.forEach((tab) => tabs.set(tab.id, tab));
      return result;
    },
    delete: async (id) => void tabs.delete(id)
  } as TaskTabRepository;
  const removed: string[] = [];
  const provisioned: string[] = [];
  const worktree = {
    provision: async (request) => {
      provisioned.push(request.tabSlug);
      return { workspaceDirectory: request.isRootTab ? ROOT : `/wt/${request.tabSlug}`, branchName: request.isRootTab ? null : 'bento/x' };
    },
    hasUncommittedChanges: async () => true,
    remove: async (directory) => void removed.push(directory),
    unlinkSharedPaths: async () => 0
  } as WorktreeGateway;
  const terminal: TerminalSessionGateway = { ensureSession: async () => undefined, killSession: async () => undefined, listSessions: async () => [] };
  const existingWorktrees: ExistingWorktreeFinder = {
    find: async (_root, directory) => (directory === WORKTREE ? { directory: WORKTREE, branchName: 'fix/login' } : null)
  };
  let id = 0;
  const lru = new LruViewSlotPolicy(3);
  const setups: Array<[string, string]> = [];
  const worktreeSetup = { setup: async (root: string, directory: string) => void setups.push([root, directory]) };
  const open = new OpenTaskTabUseCase(repo, { terminal, existingWorktrees, worktreeSetup }, lru, { next: () => `tab-${++id}-abcdef` });
  const close = new CloseTaskTabUseCase(repo, { worktree, terminal }, lru);
  return { open, close, removed, provisioned, setups };
}

const BASE = { workspaceId: 'ws', projectId: 'p', projectName: 'Projeto', projectRootPath: ROOT };

describe('aba numa worktree que já existe', () => {
  it('abre na worktree sem criar outra, com o nome da branch, e fechar não apaga nada', async () => {
    const h = harness();
    await h.open.execute(BASE);
    const adopted = await h.open.execute({ ...BASE, existingWorktreeDirectory: WORKTREE });
    if (!adopted.ok) {
      throw new Error('não abriu');
    }
    expect(adopted.value.activeTab).toMatchObject({ workspaceDirectory: WORKTREE, branchName: 'fix/login', title: 'fix/login', isRootTab: false, keepsWorktree: true });
    expect(h.provisioned).toHaveLength(0);
    // Adotada, a worktree recebe a configuração do projeto (links e .env), sem sobrescrever nada.
    expect(h.setups).toEqual([[ROOT, WORKTREE]]);

    // Com alterações pendentes, fechar não pergunta: a worktree fica como estava.
    const closed = await h.close.execute({ tabId: adopted.value.activeTab.id });
    expect(closed.ok).toBe(true);
    expect(h.removed).toEqual([]);
  });

  it('pasta que não é worktree do projeto é recusada; duas abas na mesma worktree, não', async () => {
    const h = harness();
    await expect(h.open.execute({ ...BASE, existingWorktreeDirectory: '/etc' })).rejects.toThrow('não é uma worktree');
    const first = await h.open.execute({ ...BASE, existingWorktreeDirectory: WORKTREE });
    const second = await h.open.execute({ ...BASE, existingWorktreeDirectory: WORKTREE });
    expect(first.ok && second.ok && second.value.tabs.map((tab) => tab.workspaceDirectory)).toEqual([WORKTREE, WORKTREE]);
  });

  it('a primeira aba do projeto numa worktree não vira aba raiz', async () => {
    const h = harness();
    const adopted = await h.open.execute({ ...BASE, existingWorktreeDirectory: WORKTREE });
    expect(adopted.ok && adopted.value.activeTab.isRootTab).toBe(false);
  });
});
