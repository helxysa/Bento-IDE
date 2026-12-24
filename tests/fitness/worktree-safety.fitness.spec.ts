import { describe, expect, it } from 'vitest';
import {
  RemoveWorktreeUseCase,
  type ProjectResourcesDto,
  CloseTaskTabUseCase,
  DirtyWorktreeOnCloseError,
  LruViewSlotPolicy,
  OpenTaskTabUseCase,
  type TaskTab,
  type TaskTabRepository,
  type TerminalSessionGateway,
  type WorktreeGateway
} from '@bento/core-domain';

class MemoryTabRepo implements TaskTabRepository {
  private readonly store = new Map<string, TaskTab>();
  public async findByProject(projectId: string): Promise<ReadonlyArray<TaskTab>> {
    return Array.from(this.store.values()).filter((tab) => tab.projectId === projectId);
  }
  public async findById(tabId: string): Promise<TaskTab | null> {
    return this.store.get(tabId) ?? null;
  }
  public async findAll(): Promise<ReadonlyArray<TaskTab>> {
    return Array.from(this.store.values());
  }
  public async save(tab: TaskTab): Promise<void> {
    this.store.set(tab.id, tab);
  }
  public async saveMany(tabs: ReadonlyArray<TaskTab>): Promise<void> {
    for (const tab of tabs) {
      this.store.set(tab.id, tab);
    }
  }
  public async delete(tabId: string): Promise<void> {
    this.store.delete(tabId);
  }
}

describe('FF-06: Proteção Obrigatória contra Destruição de Worktree Sujo', () => {
  it('bloqueia fechamento sem force=true preservando worktree, sessão tmux e registro', async () => {
    const repo = new MemoryTabRepo();
    const lruPolicy = new LruViewSlotPolicy(3);
    let removedCount = 0;
    let killedCount = 0;
    let seq = 0;

    const worktreeGateway: WorktreeGateway = {
      provision: async (req) => ({
        workspaceDirectory: req.isRootTab ? req.projectRootPath : `/tmp/wt/${req.tabSlug}`,
        branchName: req.isRootTab ? null : `bento/${req.tabSlug}`
      }),
      hasUncommittedChanges: async () => true,
      unlinkSharedPaths: async () => 0,
      remove: async () => {
        removedCount += 1;
      }
    };

    const terminalGateway: TerminalSessionGateway = {
      ensureSession: async () => undefined,
      killSession: async () => {
        killedCount += 1;
      },
      listSessions: async () => []
    };

    const openUseCase = new OpenTaskTabUseCase(repo, { worktree: worktreeGateway, terminal: terminalGateway }, lruPolicy, {
      next: () => `tab-${++seq}`
    });
    const closeUseCase = new CloseTaskTabUseCase(repo, { worktree: worktreeGateway, terminal: terminalGateway }, lruPolicy);

    await openUseCase.execute({
      workspaceId: 'ws-1',
      projectId: 'proj-1',
      projectName: 'Falcon',
      projectRootPath: '/home/dev/falcon'
    });
    const second = await openUseCase.execute({
      workspaceId: 'ws-1',
      projectId: 'proj-1',
      projectName: 'Falcon',
      projectRootPath: '/home/dev/falcon'
    });
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    // Worktree só pelo create_worktree: gravada na aba, é ela que fechar a aba apagaria.
    const withWorktree = await repo.findById(second.value.activeTab.id);
    withWorktree?.addCheckouts([{ repositoryPath: '.', directory: '/home/dev/falcon/worktrees/x', branchName: 'feat/x', baseBranch: 'main' }]);
    await repo.save(withWorktree as TaskTab);

    const blocked = await closeUseCase.execute({ tabId: second.value.activeTab.id });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error).toBeInstanceOf(DirtyWorktreeOnCloseError);
    }
    expect(removedCount).toBe(0);
    expect(killedCount).toBe(0);
    expect(await repo.findById(second.value.activeTab.id)).not.toBeNull();

    const forced = await closeUseCase.execute({ tabId: second.value.activeTab.id, force: true });
    expect(forced.ok).toBe(true);
    expect(removedCount).toBe(1);
    // A aba tem duas sessões: o terminal e a do Claude.
    expect(killedCount).toBe(2);
    expect(await repo.findById(second.value.activeTab.id)).toBeNull();
  });
});

describe('FF-06: tela Recursos também não apaga worktree suja sem force', () => {
  it('sem force não chega ao git; com force, sim', async () => {
    const resources = {
      worktrees: [{ directory: '/p/worktrees/suja', label: 'worktrees/suja', isRoot: false, branchName: null, tabTitles: [], dirty: true, diskBytes: null, memoryBytes: 0 }]
    } as unknown as ProjectResourcesDto;
    const removed: boolean[] = [];
    const useCase = new RemoveWorktreeUseCase({ execute: async () => resources }, { remove: async (_dir, options) => void removed.push(options.force) });
    await expect(useCase.execute('t1', '/p/worktrees/suja', false)).rejects.toThrow();
    expect(removed).toEqual([]);
    await useCase.execute('t1', '/p/worktrees/suja', true);
    expect(removed).toEqual([true]);
  });
});
