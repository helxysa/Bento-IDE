import { describe, expect, it } from 'vitest';
import { type EnvironmentGateway } from '../domain/EnvironmentGateway';
import { LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { type TaskTab, type TaskTabCheckout } from '../domain/TaskTab';
import { DirtyWorktreeOnCloseError, UnsharedCommitsOnCloseError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type WorktreeGateway } from '../domain/WorktreeGateway';
import { CloseTaskTabUseCase } from './CloseTaskTabUseCase';
import { OpenTaskTabUseCase } from './OpenTaskTabUseCase';
import { ReapOrphanEnvironmentsUseCase } from './ReapOrphanEnvironmentsUseCase';
import { ReleaseProjectTabsUseCase } from './ReleaseProjectTabsUseCase';

function memoryRepo(): TaskTabRepository {
  const items = new Map<string, TaskTab>();
  return {
    findAll: async () => [...items.values()],
    findByProject: async (projectId) => [...items.values()].filter((tab) => tab.projectId === projectId),
    findById: async (tabId) => items.get(tabId) ?? null,
    update: async (change) => {
      const all = [...items.values()];
      const result = change(all);
      all.forEach((tab) => items.set(tab.id, tab));
      return result;
    },
    delete: async (tabId) => {
      items.delete(tabId);
    }
  };
}

function harness() {
  const removed: string[] = [];
  const killed: string[] = [];
  const dirty = new Set<string>();
  const unshared: string[] = [];
  const failRemoval = new Set<string>();
  const worktree: WorktreeGateway = {
    provision: async (req) => ({
      workspaceDirectory: req.isRootTab ? req.projectRootPath : `/wt/${req.tabSlug}`,
      branchName: req.isRootTab ? null : `bento/${req.tabSlug}`
    }),
    hasUncommittedChanges: async (dir) => dirty.has(dir),
    unlinkSharedPaths: async () => 0,
    remove: async (dir) => {
      if (failRemoval.has(dir)) {
        throw new Error(`falhou ${dir}`);
      }
      removed.push(dir);
    }
  };
  const environment: EnvironmentGateway = {
    provision: async (req) => ({
      environmentDirectory: `${req.projectRootPath}/worktrees/${req.environmentSlug}`,
      checkouts: req.repositories.map(
        (choice): TaskTabCheckout => ({
          repositoryPath: choice.repositoryPath,
          directory: `${req.projectRootPath}/worktrees/${req.environmentSlug}/${choice.repositoryPath}`,
          branchName: `bento/${req.environmentSlug}`,
          baseBranch: choice.baseBranch ?? null
        })
      )
    }),
    unsharedCommits: async () => unshared,
    listEnvironments: async (root) => [`${root}/worktrees/aba-2-tab-2-`, `${root}/worktrees/caiu-no-meio`],
    discard: async (dir) => {
      removed.push(dir);
      return true;
    }
  };
  const terminal: TerminalSessionGateway = {
    ensureSession: async () => undefined,
    killSession: async (name) => {
      killed.push(name);
    },
    listSessions: async () => []
  };
  const repo = memoryRepo();
  const lru = new LruViewSlotPolicy(3);
  let seq = 0;
  const gateways = { worktree, terminal, environment };
  const open = new OpenTaskTabUseCase(repo, gateways, lru, { next: () => `tab-${++seq}-abcdef` });
  const close = new CloseTaskTabUseCase(repo, gateways, lru);
  const reap = new ReapOrphanEnvironmentsUseCase(repo, environment);
  return { repo, open, close, reap, removed, killed, dirty, unshared, failRemoval, environment, release: new ReleaseProjectTabsUseCase(repo, worktree, close) };
}

const base = { workspaceId: 'w', projectId: 'p', projectName: 'Flake', projectRootPath: '/flake' };

const CHOICES = [{ repositoryPath: 'backend', baseBranch: 'develop' }, { repositoryPath: 'frontend' }];

/** "+" com repositórios marcados e, depois, o ambiente criado pelo `create_worktree` gravado na aba. */
async function openEnvironment(h: ReturnType<typeof harness>) {
  await h.open.execute(base);
  const opened = await h.open.execute({ ...base, repositories: CHOICES });
  if (!opened.ok) {
    throw new Error('não abriu');
  }
  const created = await h.environment.provision({ projectRootPath: '/flake', environmentSlug: 'aba-2-tab-2-', repositories: CHOICES });
  const tab = await h.repo.update((tabs) => {
    const current = tabs.find((item) => item.id === opened.value.activeTab.id);
    current?.addCheckouts(created.checkouts);
    return current;
  });
  if (!tab) {
    throw new Error('sem aba');
  }
  return tab.toSnapshot();
}

describe('Ambiente da pasta mãe', () => {
  it('o "+" abre na pasta mãe, sem worktree, com os repositórios marcados gravados na aba', async () => {
    const h = harness();
    await h.open.execute(base);
    const opened = await h.open.execute({ ...base, repositories: CHOICES });
    expect(opened.ok && opened.value.activeTab).toMatchObject({
      workspaceDirectory: '/flake',
      branchName: null,
      checkouts: [],
      repositories: [
        { repositoryPath: 'backend', baseBranch: 'develop' },
        { repositoryPath: 'frontend', baseBranch: null }
      ]
    });
  });

  it('as worktrees gravadas na aba são um checkout por repositório, na pasta do ambiente', async () => {
    const tab = await openEnvironment(harness());
    expect(tab.workspaceDirectory).toBe('/flake');
    expect(tab.checkouts.map((item) => [item.repositoryPath, item.baseBranch])).toEqual([
      ['backend', 'develop'],
      ['frontend', null]
    ]);
  });

  it('o X remove as duas worktrees e encerra as duas sessões', async () => {
    const h = harness();
    const tab = await openEnvironment(h);
    const closed = await h.close.execute({ tabId: tab.id });
    expect(closed.ok).toBe(true);
    expect(h.removed).toEqual(tab.checkouts.map((item) => item.directory));
    expect(h.killed).toHaveLength(2);
    expect(await h.repo.findById(tab.id)).toBeNull();
  });

  it('um checkout sujo bloqueia: nada é encerrado nem removido (R20)', async () => {
    const h = harness();
    const tab = await openEnvironment(h);
    h.dirty.add(tab.checkouts[1]?.directory ?? '');
    const blocked = await h.close.execute({ tabId: tab.id });
    expect(!blocked.ok && blocked.error).toBeInstanceOf(DirtyWorktreeOnCloseError);
    expect(h.removed).toEqual([]);
    expect(h.killed).toEqual([]);
    // A pasta mãe suja não bloqueia a outra aba (ela nunca é apagada); a worktree suja bloqueia a remoção.
    h.dirty.add('/flake');
    const release = await h.release.execute(['p']);
    expect(release.ok).toBe(false);
  });

  it('commit só na bento/... avisa antes; com force fecha', async () => {
    const h = harness();
    const tab = await openEnvironment(h);
    h.unshared.push('backend');
    const blocked = await h.close.execute({ tabId: tab.id });
    expect(!blocked.ok && blocked.error).toBeInstanceOf(UnsharedCommitsOnCloseError);
    expect(!blocked.ok && blocked.error.message).toContain('backend');
    expect(h.removed).toEqual([]);
    expect((await h.close.execute({ tabId: tab.id, force: true })).ok).toBe(true);
    expect(h.removed).toHaveLength(2);
  });

  it('remoção que falha não impede as outras e a aba fica para tentar de novo', async () => {
    const h = harness();
    const tab = await openEnvironment(h);
    h.failRemoval.add(tab.checkouts[0]?.directory ?? '');
    await expect(h.close.execute({ tabId: tab.id })).rejects.toThrow('falhou');
    expect(h.removed).toEqual([tab.checkouts[1]?.directory]);
    expect(await h.repo.findById(tab.id)).not.toBeNull();
    h.failRemoval.clear();
    expect((await h.close.execute({ tabId: tab.id })).ok).toBe(true);
  });

  it('na abertura apaga só o ambiente que nenhuma aba usa (o gravado nos checkouts de uma aba fica)', async () => {
    const h = harness();
    const tab = await openEnvironment(h);
    expect(tab.workspaceDirectory).toBe('/flake');
    expect(await h.reap.execute()).toEqual(['/flake/worktrees/caiu-no-meio']);
    expect(h.removed).toEqual(['/flake/worktrees/caiu-no-meio']);
  });
});
