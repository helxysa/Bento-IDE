import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_ACTIVE_VIEWS,
  LruViewSlotPolicy,
  OpenTaskTabUseCase,
  SwitchActiveTabUseCase,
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

describe('FF-05: Teto de Memória do Pool LRU de Abas (Máx. 3 Views Quentes)', () => {
  it('mantém no máximo 3 views ativas simultâneas e hiberna sem matar sessão tmux', async () => {
    const repo = new MemoryTabRepo();
    const killedSessions: string[] = [];
    const lruPolicy = new LruViewSlotPolicy(DEFAULT_MAX_ACTIVE_VIEWS);
    let seq = 0;

    const worktreeGateway: WorktreeGateway = {
      provision: async (req) => ({
        workspaceDirectory: req.isRootTab ? req.projectRootPath : `/tmp/wt/${req.tabSlug}`,
        branchName: req.isRootTab ? null : `bento/${req.tabSlug}`
      }),
      hasUncommittedChanges: async () => false,
      unlinkSharedPaths: async () => 0,
      remove: async () => undefined
    };

    const terminalGateway: TerminalSessionGateway = {
      ensureSession: async () => undefined,
      killSession: async (sessionName) => {
        killedSessions.push(sessionName);
      },
      listSessions: async () => []
    };

    const openUseCase = new OpenTaskTabUseCase(repo, { worktree: worktreeGateway, terminal: terminalGateway }, lruPolicy, {
      next: () => `tab-${++seq}`
    });
    const switchUseCase = new SwitchActiveTabUseCase(repo, terminalGateway, lruPolicy);

    const base = {
      workspaceId: 'ws-1',
      projectId: 'proj-1',
      projectName: 'Falcon',
      projectRootPath: '/home/dev/falcon'
    };

    const openedIds: string[] = [];
    for (let idx = 0; idx < 5; idx += 1) {
      const result = await openUseCase.execute(base);
      expect(result.ok).toBe(true);
      if (result.ok) {
        openedIds.push(result.value.activeTab.id);
        expect(result.value.lru.mountedTabIds.length).toBeLessThanOrEqual(3);
      }
    }

    expect(lruPolicy.getMountedTabIds()).toEqual([openedIds[2], openedIds[3], openedIds[4]]);
    expect(killedSessions).toEqual([]);

    const restored = await switchUseCase.execute({ tabId: openedIds[0] ?? '' });
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.value.lru.mountedTabIds).toHaveLength(3);
      expect(restored.value.lru.evictedTabId).toBe(openedIds[2]);
    }
    expect(killedSessions).toEqual([]);
  });
});
