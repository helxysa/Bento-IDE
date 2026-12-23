import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_ACTIVE_VIEWS,
  LOW_MEMORY_MAX_ACTIVE_VIEWS,
  LruViewSlotPolicy,
  TIGHT_MEMORY_MAX_ACTIVE_VIEWS,
  viewLimitForAvailableMemory,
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

describe(`FF-05: Teto de Memória do Pool LRU de Abas (Máx. ${DEFAULT_MAX_ACTIVE_VIEWS} Views Quentes)`, () => {
  it('mantém no máximo o teto de views ativas simultâneas e hiberna sem matar sessão tmux', async () => {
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
    for (let idx = 0; idx < DEFAULT_MAX_ACTIVE_VIEWS + 2; idx += 1) {
      const result = await openUseCase.execute(base);
      expect(result.ok).toBe(true);
      if (result.ok) {
        openedIds.push(result.value.activeTab.id);
        expect(result.value.lru.mountedTabIds.length).toBeLessThanOrEqual(DEFAULT_MAX_ACTIVE_VIEWS);
      }
    }

    expect(lruPolicy.getMountedTabIds()).toEqual(openedIds.slice(2));
    expect(killedSessions).toEqual([]);

    const restored = await switchUseCase.execute({ tabId: openedIds[0] ?? '' });
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.value.lru.mountedTabIds).toHaveLength(DEFAULT_MAX_ACTIVE_VIEWS);
      expect(restored.value.lru.evictedTabId).toBe(openedIds[2]);
    }
    expect(killedSessions).toEqual([]);
  });

  it('com memória apertada o app desce em degraus (6/4/2), guarda ligada no MainContainer', () => {
    expect(LOW_MEMORY_MAX_ACTIVE_VIEWS).toBeLessThan(TIGHT_MEMORY_MAX_ACTIVE_VIEWS);
    expect(TIGHT_MEMORY_MAX_ACTIVE_VIEWS).toBeLessThan(DEFAULT_MAX_ACTIVE_VIEWS);
    expect(viewLimitForAvailableMemory(1024 ** 3)).toBe(LOW_MEMORY_MAX_ACTIVE_VIEWS);
    const container = readFileSync(
      path.join(__dirname, '../../packages/desktop-shell/src/main/bootstrap/MainContainer.ts'),
      'utf8'
    );
    expect(container).toMatch(/new LruViewSlotPolicy\(DEFAULT_MAX_ACTIVE_VIEWS, \(\) => viewLimitForAvailableMemory\(os\.freemem\(\)\)\)/);
  });
});
