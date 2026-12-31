import { describe, expect, it } from 'vitest';
import { type IdGenerator } from '../../../shared';
import { LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { type TaskTab } from '../domain/TaskTab';
import {
  DirtyTabsBlockRemovalError,
  DirtyWorktreeOnCloseError,
  InvalidTaskTabTitleError,
  TaskTabNotFoundError
} from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import {
  type ProvisionWorktreeRequest,
  type ProvisionWorktreeResult,
  type WorktreeGateway
} from '../domain/WorktreeGateway';
import { CloseTaskTabUseCase } from './CloseTaskTabUseCase';
import { ListProjectTabsUseCase } from './ListProjectTabsUseCase';
import { OpenTaskTabUseCase } from './OpenTaskTabUseCase';
import { ReapOrphanSessionsUseCase } from './ReapOrphanSessionsUseCase';
import { ReleaseProjectTabsUseCase } from './ReleaseProjectTabsUseCase';
import { RenameTaskTabUseCase } from './RenameTaskTabUseCase';
import { SwitchActiveTabUseCase } from './SwitchActiveTabUseCase';

class InMemoryTaskTabRepository implements TaskTabRepository {
  private readonly items = new Map<string, TaskTab>();
  public findAll = async (): Promise<ReadonlyArray<TaskTab>> => [...this.items.values()];
  public findByProject = async (projectId: string): Promise<ReadonlyArray<TaskTab>> => [...this.items.values()].filter((tab) => tab.projectId === projectId);
  public findById = async (tabId: string): Promise<TaskTab | null> => this.items.get(tabId) ?? null;
  public update = async <T>(change: (tabs: TaskTab[]) => T): Promise<T> => {
    const all = [...this.items.values()];
    const result = change(all);
    all.forEach((tab) => this.items.set(tab.id, tab));
    return result;
  };
  public delete = async (tabId: string): Promise<void> => void this.items.delete(tabId);
}

class StubWorktreeGateway implements WorktreeGateway {
  public readonly removedDirs: string[] = [];
  public dirtyDirs = new Set<string>();
  public provisioned = 0;

  public async provision(req: ProvisionWorktreeRequest): Promise<ProvisionWorktreeResult> {
    this.provisioned += 1;
    if (req.isRootTab) {
      return { workspaceDirectory: req.projectRootPath, branchName: null };
    }
    return {
      workspaceDirectory: `/tmp/wt/${req.projectSlug}/${req.tabSlug}`,
      branchName: `bento/${req.tabSlug}`
    };
  }

  public async unlinkSharedPaths(): Promise<number> {
    return 0;
  }

  public async hasUncommittedChanges(workspaceDirectory: string): Promise<boolean> {
    return this.dirtyDirs.has(workspaceDirectory);
  }

  public async remove(workspaceDirectory: string): Promise<void> {
    this.removedDirs.push(workspaceDirectory);
  }
}

class StubTerminalGateway implements TerminalSessionGateway {
  public readonly ensuredSessions: string[] = [];
  public readonly killedSessions: string[] = [];

  public async ensureSession(req: { readonly sessionName: string }): Promise<void> {
    this.ensuredSessions.push(req.sessionName);
  }

  public async killSession(sessionName: string): Promise<void> {
    this.killedSessions.push(sessionName);
  }

  public async listSessions(): Promise<ReadonlyArray<string>> {
    return this.ensuredSessions.filter((name) => !this.killedSessions.includes(name));
  }
}

class SeqId implements IdGenerator {
  private count = 0;
  public next(): string {
    this.count += 1;
    return `tab-${this.count}-abcdef`;
  }
}

/** Aba com uma worktree gravada (como o `create_worktree` deixa): é ela que fechar a aba apaga. */
async function withWorktree(h: ReturnType<typeof createHarness>, tabId: string, name: string): Promise<string> {
  const directory = `/home/dev/projeto-x/worktrees/${name}`;
  const checkout = { repositoryPath: '.', directory, branchName: `feat/${name}`, baseBranch: 'main' };
  await h.repo.update((tabs) => tabs.find((tab) => tab.id === tabId)?.addCheckouts([checkout]));
  return directory;
}

function createHarness() {
  const repo = new InMemoryTaskTabRepository();
  const worktree = new StubWorktreeGateway();
  const terminal = new StubTerminalGateway();
  const lru = new LruViewSlotPolicy(3);
  const ids = new SeqId();
  const close = new CloseTaskTabUseCase(repo, { worktree, terminal }, lru);

  return {
    repo,
    worktree,
    terminal,
    open: new OpenTaskTabUseCase(repo, { worktree, terminal }, lru, ids),
    list: new ListProjectTabsUseCase(repo),
    switchTab: new SwitchActiveTabUseCase(repo, terminal, lru),
    close,
    release: new ReleaseProjectTabsUseCase(repo, worktree, close),
    rename: new RenameTaskTabUseCase(repo)
  };
}

describe('TaskTab Use Cases', () => {
  it('toda aba nova abre na pasta do projeto, sem worktree (nem provision), e renomeia validando título', async () => {
    const h = createHarness();
    const base = {
      workspaceId: 'ws-1',
      projectId: 'proj-1',
      projectName: 'Projeto X',
      projectRootPath: '/home/dev/projeto-x'
    };

    const tab1 = await h.open.execute(base);
    const tab2 = await h.open.execute(base);
    expect(tab1.ok && tab2.ok).toBe(true);
    if (!tab1.ok || !tab2.ok) {
      return;
    }

    expect(tab1.value.activeTab.isRootTab).toBe(true);
    expect(tab1.value.activeTab.workspaceDirectory).toBe('/home/dev/projeto-x');
    // Duas abas na mesma pasta: permitido, com sessões tmux próprias.
    expect(tab2.value.activeTab.workspaceDirectory).toBe('/home/dev/projeto-x');
    expect(tab2.value.activeTab.branchName).toBeNull();
    expect(tab2.value.activeTab.tmuxSessionName).not.toBe(tab1.value.activeTab.tmuxSessionName);
    expect(h.worktree.provisioned).toBe(0);

    const badRename = await h.rename.execute({ tabId: tab1.value.activeTab.id, title: '   ' });
    expect(badRename.ok).toBe(false);
    if (!badRename.ok) {
      expect(badRename.error).toBeInstanceOf(InvalidTaskTabTitleError);
    }

    const okRename = await h.rename.execute({
      tabId: tab1.value.activeTab.id,
      title: 'Feature Auth'
    });
    expect(okRename.ok).toBe(true);
    if (okRename.ok) {
      expect(okRename.value.title).toBe('Feature Auth');
    }
  });

  it('alterna abas, bloqueia fechamento de worktree sujo e remove com force=true', async () => {
    const h = createHarness();
    const base = {
      workspaceId: 'ws-1',
      projectId: 'proj-1',
      projectName: 'Projeto X',
      projectRootPath: '/home/dev/projeto-x'
    };

    const tab1 = await h.open.execute(base);
    const tab2 = await h.open.execute(base);
    if (!tab1.ok || !tab2.ok) {
      return;
    }

    const switched = await h.switchTab.execute({ tabId: tab1.value.activeTab.id });
    expect(switched.ok).toBe(true);

    const worktree = await withWorktree(h, tab2.value.activeTab.id, 'login');
    h.worktree.dirtyDirs.add(worktree);
    // A pasta do projeto suja não impede fechar: ela nunca é apagada.
    h.worktree.dirtyDirs.add('/home/dev/projeto-x');
    expect((await h.close.execute({ tabId: tab1.value.activeTab.id })).ok).toBe(true);
    const blocked = await h.close.execute({ tabId: tab2.value.activeTab.id });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error).toBeInstanceOf(DirtyWorktreeOnCloseError);
    }

    const forced = await h.close.execute({ tabId: tab2.value.activeTab.id, force: true });
    expect(forced.ok).toBe(true);
    expect(h.worktree.removedDirs).toEqual([worktree]);
    expect(h.terminal.killedSessions.slice(-2)).toEqual([tab2.value.activeTab.tmuxSessionName, `${tab2.value.activeTab.tmuxSessionName}_claude`]);

    const missing = await h.close.execute({ tabId: 'nao-existe' });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBeInstanceOf(TaskTabNotFoundError);
    }
  });

  it('com limpeza em segundo plano, a aba sai da lista antes do tmux e da worktree', async () => {
    const h = createHarness();
    const base = { workspaceId: 'ws-1', projectId: 'proj-1', projectName: 'Projeto X', projectRootPath: '/home/dev/projeto-x' };
    await h.open.execute(base);
    const tab2 = await h.open.execute(base);
    if (!tab2.ok) {
      throw new Error('aba do teste não abriu');
    }
    const worktree = await withWorktree(h, tab2.value.activeTab.id, 'bg');
    h.terminal.ensuredSessions.push(`${tab2.value.activeTab.tmuxSessionName}_cmd2`, `${tab2.value.activeTab.tmuxSessionName}_cmd2x`);
    const pending: Array<() => Promise<void>> = [];
    const close = new CloseTaskTabUseCase(h.repo, { worktree: h.worktree, terminal: h.terminal }, new LruViewSlotPolicy(3), (work) => pending.push(work));

    const closed = await close.execute({ tabId: tab2.value.activeTab.id });
    expect(closed.ok && closed.value.remainingTabs).toHaveLength(1);
    expect(h.worktree.removedDirs).toEqual([]);
    expect(h.terminal.killedSessions).toEqual([]);

    await Promise.all(pending.map((work) => work()));
    expect(h.worktree.removedDirs).toEqual([worktree]);
    expect(h.terminal.killedSessions).toContain(tab2.value.activeTab.tmuxSessionName);
    // Terminais que espelham comandos do Claude saem junto; nome parecido de outra coisa fica.
    expect(h.terminal.killedSessions).toContain(`${tab2.value.activeTab.tmuxSessionName}_cmd2`);
    expect(h.terminal.killedSessions).not.toContain(`${tab2.value.activeTab.tmuxSessionName}_cmd2x`);
  });

  it('remover workspace/projeto fecha as abas dele: worktree, branch e tmux saem; raiz fica', async () => {
    const h = createHarness();
    const base = { workspaceId: 'ws-1', projectId: 'proj-1', projectName: 'Projeto X', projectRootPath: '/home/dev/projeto-x' };
    const other = { ...base, projectId: 'proj-2', projectRootPath: '/home/dev/outro' };
    const root = await h.open.execute(base);
    const tab2 = await h.open.execute(base);
    const kept = await h.open.execute(other);
    if (!root.ok || !tab2.ok || !kept.ok) {
      throw new Error('abas do teste não abriram');
    }
    const worktree = await withWorktree(h, tab2.value.activeTab.id, 'rel');
    h.worktree.dirtyDirs.add('/home/dev/projeto-x');

    const released = await h.release.execute(['proj-1']);
    expect(released.ok && [...released.value].sort()).toEqual([root.value.activeTab.id, tab2.value.activeTab.id].sort());
    expect(h.worktree.removedDirs).toEqual([worktree]);
    expect(h.terminal.killedSessions).toEqual(expect.arrayContaining([root.value.activeTab.tmuxSessionName, tab2.value.activeTab.tmuxSessionName]));
    expect(await h.repo.findByProject('proj-1')).toEqual([]);
    expect(await h.repo.findByProject('proj-2')).toHaveLength(1);
  });

  it('worktree suja bloqueia a remoção inteira: nenhuma aba é fechada nem apagada', async () => {
    const h = createHarness();
    const base = { workspaceId: 'ws-1', projectId: 'proj-1', projectName: 'Projeto X', projectRootPath: '/home/dev/projeto-x' };
    await h.open.execute(base);
    const tab2 = await h.open.execute(base);
    const tab3 = await h.open.execute(base);
    if (!tab2.ok || !tab3.ok) {
      throw new Error('abas do teste não abriram');
    }
    h.worktree.dirtyDirs.add(await withWorktree(h, tab3.value.activeTab.id, 'suja'));

    const blocked = await h.release.execute(['proj-1']);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error).toBeInstanceOf(DirtyTabsBlockRemovalError);
      expect(blocked.error.message).toContain(tab3.value.activeTab.title);
    }
    expect(h.worktree.removedDirs).toEqual([]);
    expect(h.terminal.killedSessions).toEqual([]);
    expect(await h.repo.findByProject('proj-1')).toHaveLength(3);
  });

  it('na abertura, encerra só sessões bento_* sem aba; a _claude de aba existente fica', async () => {
    const h = createHarness();
    const tab = await h.open.execute({ workspaceId: 'ws-1', projectId: 'proj-1', projectName: 'Projeto X', projectRootPath: '/home/dev/projeto-x' });
    if (!tab.ok) {
      throw new Error('aba do teste não abriu');
    }
    const own = tab.value.activeTab.tmuxSessionName;
    h.terminal.ensuredSessions.push(`${own}_claude`, `${own}_cmd4`, 'bento_velha_1_abcd', 'bento_velha_1_abcd_claude', 'bento_velha_1_abcd_cmd1', 'pessoal');

    const reaped = await new ReapOrphanSessionsUseCase(h.repo, h.terminal).execute();
    expect(reaped).toEqual(['bento_velha_1_abcd', 'bento_velha_1_abcd_claude', 'bento_velha_1_abcd_cmd1']);
    expect(await h.terminal.listSessions()).toEqual([own, `${own}_claude`, `${own}_cmd4`, 'pessoal']);
  });

});
