import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskTab, TaskTabTitle, type TaskTabRepository } from '../../task-tabs';
import { type TabProcess, type TabProcessFindings } from '../domain/TabProcessItems';
import { LeftoverTickets } from '../domain/LeftoverTickets';
import { ListTabLeftoversUseCase, StopTabLeftoversUseCase } from './TabLeftoversUseCases';

function tabOf(id: string, title: string, session: string, directory = '/p'): TaskTab {
  const name = TaskTabTitle.create(title);
  if (!name.ok) {
    throw name.error;
  }
  return TaskTab.create({
    id,
    workspaceId: 'ws',
    projectId: 'proj',
    title: name.value,
    index: 1,
    workspaceDirectory: directory,
    branchName: null,
    isRootTab: true,
    tmuxSessionName: session,
    portOffset: 0
  });
}

const item = (pid: number, changes: Partial<TabProcess> = {}): TabProcess => ({
  pid,
  startTime: pid * 10,
  name: 'node',
  folder: '/p/backend',
  memoryBytes: 5,
  ports: [3333],
  detached: true,
  usedBy: [],
  tree: [{ pid, startTime: pid * 10 }],
  launch: { argv: ['node'], executable: '/usr/bin/node', folder: '/p/backend', port: null },
  ...changes
});

const found = (items: TabProcess[]): TabProcessFindings & { ok: boolean } => ({ ok: true, byTab: new Map([['bento_a', items]]), closed: [], unidentified: [] });

function setup(scan: () => Promise<TabProcessFindings & { ok: boolean }>) {
  const mine = tabOf('a', 'Login', 'bento_a', '/p/worktrees/login');
  mine.addCheckouts([{ repositoryPath: '.', directory: '/p/worktrees/login', branchName: 'login', baseBranch: 'main' }]);
  const tabs = [mine, tabOf('b', 'Contratos', 'bento_b')];
  const repository = {
    findAll: async () => tabs,
    findById: async (id: string) => tabs.find((tab) => tab.id === id) ?? null,
    findByProject: async () => tabs
  } as unknown as TaskTabRepository;
  const scanner = { scan: vi.fn(scan) };
  const tickets = new LeftoverTickets();
  const projects = { locate: async () => ({ name: 'p', rootPath: '/p', sharedPaths: [], mainBranches: [] }) };
  const list = new ListTabLeftoversUseCase(repository, scanner, projects, tickets);
  const stopper = { stop: vi.fn(async () => [] as string[]) };
  const report = vi.fn();
  return { list, scanner, stopper, report, stop: new StopTabLeftoversUseCase(tickets, stopper, report) };
}

afterEach(() => vi.useRealTimers());

describe('o que a aba deixou rodando', () => {
  it('lista com pasta relativa ao projeto, abas que usam pelo nome e o que perde a pasta', async () => {
    const h = setup(async () =>
      found([item(1, { usedBy: ['bento_b'] }), item(2, { detached: false, folder: '/p/worktrees/login/api' })])
    );
    const list = await h.list.execute('a');
    expect(h.scanner.scan).toHaveBeenCalledWith(['bento_a', 'bento_b']);
    expect(list.ok).toBe(true);
    expect(list.items).toEqual([
      { pid: 1, name: 'node', ports: [3333], folder: 'backend', memoryBytes: 5, attached: false, usedBy: ['Contratos'], folderRemoved: false },
      { pid: 2, name: 'node', ports: [3333], folder: 'worktrees/login/api', memoryBytes: 5, attached: true, usedBy: [], folderRemoved: true }
    ]);
  });

  it('só encerra o que está no ticket e é solto, com o instante de início guardado; o ticket vale uma vez', async () => {
    const h = setup(async () => found([item(1), item(2, { detached: false })]));
    const { ticket } = await h.list.execute('a');
    await h.stop.execute({ ticket, pids: [1, 2, 99] });
    expect(h.stopper.stop).toHaveBeenCalledWith([{ pid: 1, startTime: 10, name: 'node' }]);
    await h.stop.execute({ ticket, pids: [1] });
    expect(h.stopper.stop).toHaveBeenCalledTimes(1);
  });

  it('o que não saiu é avisado; erro ao desligar não sobe (a worktree ainda precisa sair)', async () => {
    const h = setup(async () => found([item(1)]));
    h.stopper.stop.mockResolvedValueOnce(['node']);
    await h.stop.execute({ ticket: (await h.list.execute('a')).ticket, pids: [1] });
    expect(h.report).toHaveBeenLastCalledWith(['node']);
    h.stopper.stop.mockRejectedValueOnce(new Error('EPERM'));
    await h.stop.execute({ ticket: (await h.list.execute('a')).ticket, pids: [1] });
    expect(h.report).toHaveBeenLastCalledWith(['node']);
  });

  it('leitura que falha ou passa de 3 s não lista nada e diz que não conferiu', async () => {
    const failed = setup(async () => ({ ...found([item(1)]), ok: false }));
    expect(await failed.list.execute('a')).toMatchObject({ ok: false, items: [] });
    vi.useFakeTimers();
    const slow = setup(() => new Promise(() => undefined));
    const pending = slow.list.execute('a');
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toMatchObject({ ok: false, items: [] });
  });
});

describe('manter no fechamento', () => {
  it('o que ficou de fora conta como visto', async () => {
    const tickets = new LeftoverTickets();
    const item = (pid: number) => ({ pid, startTime: pid * 10, name: 'node', folder: '/p', memoryBytes: 1, ports: [1], detached: true, usedBy: [], tree: [{ pid, startTime: pid * 10 }], launch: { argv: [], executable: '', folder: '/p', port: null } });
    const ticket = tickets.issue([item(1), item(2)]);
    const mark = vi.fn(async () => undefined);
    await new StopTabLeftoversUseCase(tickets, { stop: async () => [] }, () => undefined, { seen: async () => new Set(), mark }).execute({ ticket, pids: [1] });
    expect(mark).toHaveBeenCalledWith(['2:20']);
  });
});
