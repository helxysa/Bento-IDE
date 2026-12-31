import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  CloseTaskTabUseCase,
  CreateTabWorktreeUseCase,
  LruViewSlotPolicy,
  OpenTaskTabUseCase,
  RenameTaskTabUseCase,
  TaskTab,
  type TaskTabSnapshot,
  type WorktreeGateway
} from '@bento/core-domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonFileTaskTabRepository } from './JsonFileTaskTabRepository';

let tempDir = '';
let filePath = '';

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-tabs-repo-'));
  filePath = path.join(tempDir, 'tabs.json');
});

afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function tabOf(id: string, projectId = 'proj-1'): TaskTab {
  const snapshot: TaskTabSnapshot = {
    id,
    workspaceId: 'ws-1',
    projectId,
    title: `Aba ${id}`,
    index: 1,
    status: 'active',
    workspaceDirectory: `/tmp/wt/${id}`,
    branchName: `bento/${id}`,
    baseBranch: null,
    isRootTab: false,
    tmuxSessionName: `bento-${id}`,
    portOffset: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    checkouts: []
  };
  const result = TaskTab.rehydrate(snapshot);
  if (!result.ok) {
    throw result.error;
  }
  return result.value;
}

describe('JsonFileTaskTabRepository', () => {
  it('sem arquivo, lista vazia e findById nulo', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    expect(await repo.findByProject('proj-1')).toEqual([]);
    expect(await repo.findById('x')).toBeNull();
    expect(await repo.findAll()).toEqual([]);
  });

  it('salva, relê por projeto e por id', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.update((tabs) => tabs.push(tabOf('a'), tabOf('b'), tabOf('c', 'proj-2')));
    const doProjeto = await repo.findByProject('proj-1');
    expect(doProjeto.map((tab) => tab.id)).toEqual(['a', 'b']);
    expect((await repo.findById('c'))?.projectId).toBe('proj-2');
    expect((await repo.findAll()).map((tab) => tab.id)).toEqual(['a', 'b', 'c']);
  });

  it('gravação que falha não muda o arquivo nem trava a próxima', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    const broken = repo.update((tabs) => {
      tabs.push(tabOf('a'));
      throw new Error('parou no meio');
    });
    const next = repo.update((tabs) => tabs.push(tabOf('b')));
    await expect(broken).rejects.toThrow('parou no meio');
    await next;
    expect((await repo.findAll()).map((tab) => tab.id)).toEqual(['b']);
  });

  it('delete remove só a aba pedida', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.update((tabs) => tabs.push(tabOf('a'), tabOf('b')));
    await repo.delete('a');
    expect((await repo.findByProject('proj-1')).map((tab) => tab.id)).toEqual(['b']);
  });

  it('arquivo com formato inválido falha com mensagem clara', async () => {
    await fs.writeFile(filePath, '{"version":2}', 'utf-8');
    const repo = new JsonFileTaskTabRepository(filePath);
    await expect(repo.findByProject('proj-1')).rejects.toThrow(/Falha ao ler tabs\.json/);
  });

  it('guarda a leitura em memória e relê quando o arquivo muda por fora', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.update((tabs) => tabs.push(tabOf('a')));
    const raw = await fs.readFile(filePath, 'utf-8');
    // Outro processo grava de forma atômica (inode novo): a leitura seguinte vê a mudança.
    const outside = JSON.parse(raw) as { tabs: Array<{ title: string }> };
    outside.tabs[0]!.title = 'Mudou por fora';
    await fs.writeFile(`${filePath}.tmp`, JSON.stringify(outside), 'utf-8');
    await fs.rename(`${filePath}.tmp`, filePath);
    expect((await repo.findById('a'))?.toSnapshot().title).toBe('Mudou por fora');
    await fs.rm(filePath);
    expect(await repo.findAll()).toEqual([]);
  });
});

/** Uma espera que o teste solta na hora certa (o terminal subindo, a worktree sendo criada). */
function gate() {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

const LOJA = { workspaceId: 'ws-1', projectId: 'loja', projectName: 'Loja', projectRootPath: '/dev/loja' };
const FOLDER = { workspaceDirectory: '/dev/loja', branchName: null, baseBranch: null, isRootTab: true, keepsWorktree: false, checkouts: [], repositories: [] };

/** Os casos de uso de verdade sobre o arquivo de verdade; só o terminal e o git são de mentira. */
function racing() {
  const repo = new JsonFileTaskTabRepository(filePath);
  const lru = new LruViewSlotPolicy(3);
  const wait = { terminal: async (): Promise<void> => undefined, worktree: async (): Promise<void> => undefined };
  const terminal = { ensureSession: () => wait.terminal(), killSession: async () => undefined, listSessions: async () => [] };
  const discarded: string[] = [];
  let seq = 0;
  const open = new OpenTaskTabUseCase(repo, { terminal }, lru, { next: () => `${++seq}-tab-abcdef` });
  const create = new CreateTabWorktreeUseCase(
    repo,
    {
      create: async (request) => {
        await wait.worktree();
        const directory = `/dev/loja/worktrees/${request.task}`;
        return { directory, checkouts: [{ repositoryPath: '.', directory, branchName: request.branchName, baseBranch: 'main' }] };
      },
      discard: async (created) => void discarded.push(created.directory),
      setup: async () => undefined
    },
    { locate: async () => ({ name: 'Loja', rootPath: '/dev/loja', sharedPaths: [], mainBranches: ['main'] }) }
  );
  const worktree = { hasUncommittedChanges: async () => false, remove: async () => undefined } as unknown as WorktreeGateway;
  const close = new CloseTaskTabUseCase(repo, { worktree, terminal }, lru);
  const openTab = async (title: string) => {
    const opened = await open.execute({ ...LOJA, title });
    if (!opened.ok) {
      throw opened.error;
    }
    return opened.value.activeTab.id;
  };
  const titles = async () => (await repo.findAll()).map((tab) => tab.title.value);
  return { repo, wait, open, openTab, create, close, rename: new RenameTaskTabUseCase(repo), discarded, titles };
}

describe('abas que mudam ao mesmo tempo', () => {
  it('duas abertas juntas ficam as duas, cada uma com o seu número e as suas portas', async () => {
    const h = racing();
    await Promise.all(['A', 'B', 'C'].map((title) => h.open.openInBackground({ ...LOJA, title }, FOLDER)));
    const tabs = await h.repo.findAll();
    expect(tabs.map((tab) => tab.title.value).sort()).toEqual(['A', 'B', 'C']);
    expect(tabs.map((tab) => tab.portOffset).sort((a, b) => a - b)).toEqual([0, 20, 40]);
  });

  it('fechada, renomeada ou com worktree nova enquanto outra abre: nada volta atrás', async () => {
    const h = racing();
    const [a, b] = [await h.openTab('A'), await h.openTab('B')];
    const slow = gate();
    h.wait.terminal = () => slow.opened;
    const opening = h.openTab('C');
    await h.close.execute({ tabId: b });
    await h.rename.execute({ tabId: a, title: 'A nova' });
    await h.create.execute(a, { task: 'login' });
    slow.open();
    await opening;
    expect(await h.titles()).toEqual(['A nova', 'C']);
    expect((await h.repo.findById(a))?.checkouts.map((item) => item.branchName)).toEqual(['login']);
  });

  it('aba fechada enquanto a worktree dela é criada não volta, e a worktree é desfeita', async () => {
    const h = racing();
    const a = await h.openTab('A');
    const slow = gate();
    h.wait.worktree = () => slow.opened;
    const creating = h.create.execute(a, { task: 'login' });
    await h.close.execute({ tabId: a });
    slow.open();
    await expect(creating).rejects.toThrow('fechada');
    expect(await h.titles()).toEqual([]);
    expect(h.discarded).toEqual(['/dev/loja/worktrees/login']);
  });

  it('terminal que não sobe não deixa aba na lista', async () => {
    const h = racing();
    h.wait.terminal = () => Promise.reject(new Error('sem terminal'));
    await expect(h.openTab('A')).rejects.toThrow('sem terminal');
    expect(await h.titles()).toEqual([]);
  });
});
