import { describe, expect, it, vi } from 'vitest';
import { TaskTab, TaskTabTitle, type TaskTabRepository } from '../../task-tabs';
import { LeftoverTickets } from '../domain/LeftoverTickets';
import { type RelaunchRecipe } from '../domain/RelaunchRecipe';
import { ServerStates } from '../domain/ServerStates';
import { type TabProcess } from '../domain/TabProcessItems';
import { ListServersUseCase } from './ListServersUseCase';
import { StartServerUseCases } from './StartServerUseCases';

function tabOf(id: string, title: string, session: string, projectId = 'proj'): TaskTab {
  const name = TaskTabTitle.create(title);
  if (!name.ok) {
    throw name.error;
  }
  return TaskTab.create({ id, workspaceId: 'ws', projectId, title: name.value, index: 1, workspaceDirectory: id === 'b' ? '/wt/b' : projectId === 'proj' ? '/p' : '/q', branchName: null, isRootTab: true, tmuxSessionName: session, portOffset: 0 });
}

const item = (pid: number, folder: string, changes: Partial<TabProcess> = {}): TabProcess => ({
  pid,
  startTime: pid,
  name: 'node',
  folder,
  memoryBytes: 10,
  ports: [3000 + pid],
  detached: true,
  usedBy: [],
  tree: [{ pid, startTime: pid }],
  launch: { argv: ['node', 's.js'], executable: '/usr/bin/node', folder, port: null },
  ...changes
});

function store(initial: RelaunchRecipe[] = []) {
  const recipes = new Map(initial.map((recipe) => [recipe.id, recipe]));
  return {
    recipes,
    all: async () => [...recipes.values()],
    save: async (list: ReadonlyArray<RelaunchRecipe>) => void list.forEach((recipe) => recipes.set(recipe.id, recipe)),
    remove: async (id: string) => void recipes.delete(id)
  };
}

function panel(found: { byTab?: [string, TabProcess[]][]; closed?: TabProcess[] }, saved: RelaunchRecipe[] = [], secrets: Record<string, string[]> = {}) {
  const tabs = [tabOf('a', 'Login', 'bento_a'), tabOf('b', 'Contratos', 'bento_b'), tabOf('o', 'Outro', 'bento_o', 'other')];
  const repository = { findAll: async () => tabs } as unknown as TaskTabRepository;
  const recipes = store(saved);
  const states = new ServerStates();
  const seen = { seen: async () => new Set<string>(), mark: vi.fn(async () => undefined) };
  const list = new ListServersUseCase({
    tabs: repository,
    scanner: { scan: async () => ({ ok: true, byTab: new Map(found.byTab ?? []), closed: found.closed ?? [], unidentified: [] }) },
    projects: { locate: async () => ({ name: 'boss', rootPath: '/p', sharedPaths: [], mainBranches: [] }) },
    tickets: new LeftoverTickets({ attached: true, kept: 2 }),
    recipes,
    seen,
    states,
    secretsOf: async (directory: string) => secrets[directory] ?? [],
    now: () => new Date('2026-12-30T12:00:00Z')
  });
  return { list, recipes, states, seen };
}

const recipe: RelaunchRecipe = { id: 'aaaaaaaa', tabSession: 'bento_a', name: 'node', folder: '/p/api', argv: ['node', 's.js'], nodeDir: null, port: null, ports: [3333] };

describe('painel de servidores', () => {
  const ask = { workspaceId: 'ws', projectId: 'proj', open: true };

  it('mostra os do projeto com o nome da pasta, as abas que usam e o que é de aba fechada no fim', async () => {
    const h = panel({
      byTab: [
        ['bento_a', [item(1, '/p/backend', { usedBy: ['bento_b'] })]],
        ['bento_o', [item(2, '/q')]]
      ],
      closed: [item(3, '/tmp/x')]
    });
    const result = await h.list.execute(ask);
    expect(result).toMatchObject({ ok: true, projectName: 'boss', readAt: '2026-12-30T12:00:00.000Z' });
    expect(result.items.map((row) => [row.title, row.state, row.tabs.map((tab) => tab.title), row.unseen])).toEqual([
      ['backend', 'ligado', ['Login', 'Contratos'], false],
      ['/tmp/x', 'ligado', [], true]
    ]);
    expect(JSON.stringify(result)).not.toContain('s.js');
  });

  it('guarda a receita do que viu; desligado continua na lista, e ligando ou falhou aparecem', async () => {
    const h = panel({ byTab: [['bento_a', [item(1, '/p/backend')]]] }, [recipe]);
    const first = await h.list.execute(ask);
    expect(h.recipes.recipes.size).toBe(2);
    expect(first.items.map((row) => [row.title, row.state, row.canStart])).toEqual([
      ['backend', 'ligado', true],
      ['api', 'desligado', true]
    ]);
    h.states.fail(recipe.id, 'não escutou em 20 s');
    expect((await h.list.execute(ask)).items[1]).toMatchObject({ state: 'falhou', reason: 'não escutou em 20 s' });
    h.states.begin(recipe.id);
    expect((await h.list.execute(ask)).items[1]?.state).toBe('ligando');
  });

  it('aberto, marca como visto; fechado, só conta', async () => {
    const h = panel({ closed: [item(3, '/tmp/x')] });
    await h.list.execute({ ...ask, open: false });
    expect(h.seen.mark).not.toHaveBeenCalled();
    await h.list.execute(ask);
    expect(h.seen.mark).toHaveBeenCalledWith(['3:3']);
  });

  it('execução de teste (portas sorteadas) não vira receita, e a receita velha assim sai', async () => {
    const test = item(1, '/p', { ports: [42431, 45745], launch: { argv: ['node', 'yarn', 'check:all'], executable: '/usr/bin/node', folder: '/p', port: null } });
    const h = panel({ byTab: [['bento_a', [test]]] }, [{ ...recipe, id: 'bbbbbbbb', folder: '/p/x', argv: ['node', 'yarn', 'check:all'], ports: [42431] }]);
    const result = await h.list.execute(ask);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ canStart: false, reason: 'porta temporária (teste ou build)' });
    expect(h.recipes.recipes.size).toBe(0);
  });

  it('porta alta pedida no comando ou no PORT continua sendo servidor', async () => {
    const high = (argv: string[], port: number | null) => item(1, '/p', { ports: [54321], launch: { argv, executable: '/usr/bin/node', folder: '/p', port } });
    for (const found of [high(['node', 's.js', '--port=54321'], null), high(['node', 's.js'], 54321)]) {
      const h = panel({ byTab: [['bento_a', [found]]] });
      expect((await h.list.execute(ask)).items[0]).toMatchObject({ canStart: true });
    }
    const low = panel({ byTab: [['bento_a', [item(1, '/p', { ports: [32767] })]]] });
    expect((await low.list.execute(ask)).items[0]).toMatchObject({ canStart: true });
  });

  it('sem receita, o item diz por que não dá para ligar de novo', async () => {
    const h = panel({ byTab: [['bento_a', [item(1, '/p', { launch: { argv: ['node', '--token=x'], executable: '/usr/bin/node', folder: '/p', port: null } })]]] });
    expect((await h.list.execute(ask)).items[0]).toMatchObject({ title: 'boss', canStart: false, reason: 'o comando tem senha ou token' });
    expect(h.recipes.recipes.size).toBe(0);
  });
});

describe('painel: segredo, receita velha, aba fechada e worktree', () => {
  const ask = { workspaceId: 'ws', projectId: 'proj', open: true };
  const running = (folder: string, argv: string[], ports = [3333]) => item(1, folder, { ports, launch: { argv, executable: '/usr/bin/node', folder, port: null } });
  const saved = (changes: Partial<RelaunchRecipe> = {}) => ({ ...recipe, folder: '/p/api', ...changes });

  it('o segredo da aba dona não é gravado', async () => {
    const h = panel({ byTab: [['bento_b', [running('/wt/b/api', ['node', 's.js', 'hunter2'])]]] }, [], { '/wt/b': ['hunter2'] });
    expect((await h.list.execute(ask)).items[0]).toMatchObject({ canStart: false, reason: 'o comando tem senha ou token' });
    expect(h.recipes.recipes.size).toBe(0);
  });

  it('comando que ganhou segredo tira a receita antiga, e receita parada com segredo sai', async () => {
    const now = panel({ byTab: [['bento_a', [running('/p/api', ['node', 's.js', '--token=x'])]]] }, [saved()]);
    expect((await now.list.execute(ask)).items).toHaveLength(1);
    expect(now.recipes.recipes.size).toBe(0);
    const later = panel({}, [saved({ argv: ['node', 'hunter2'] })], { '/p': ['hunter2'] });
    expect((await later.list.execute(ask)).items).toEqual([]);
    expect(later.recipes.recipes.size).toBe(0);
  });

  it('servidor mantido de aba fechada não aparece em dobro nem é religado sem a aba', async () => {
    const h = panel({ closed: [running('/p/api', ['node', 's.js'])] }, [saved({ tabSession: 'bento_fechada' })]);
    expect((await h.list.execute(ask)).items.map((row) => row.state)).toEqual(['ligado']);
    const off = panel({}, [saved({ tabSession: 'bento_fechada' })]);
    expect((await off.list.execute(ask)).items).toEqual([]);
    expect(off.recipes.recipes.size).toBe(0);
  });

  it('porta extra que muda não deixa linha fantasma', async () => {
    const h = panel({ byTab: [['bento_a', [running('/p/api', ['node', 's.js'], [3333, 9229])]]] }, [saved()]);
    expect((await h.list.execute(ask)).items).toHaveLength(1);
    expect([...h.recipes.recipes.values()].map((entry) => entry.ports)).toEqual([[3333, 9229]]);
  });

  it('em worktree, o título é relativo à pasta da aba', async () => {
    const h = panel({ byTab: [['bento_b', [running('/wt/b/backend', ['node', 's.js'])]]] });
    expect((await h.list.execute(ask)).items[0]?.title).toBe('backend');
  });

  it('falha ao reiniciar aparece no servidor que continua ligado', async () => {
    const h = panel({ byTab: [['bento_a', [running('/p/api', ['node', 's.js'])]]] });
    const id = (await h.list.execute(ask)).items[0]?.id ?? '';
    h.states.fail(id, 'não deu para desligar');
    expect((await h.list.execute(ask)).items[0]).toMatchObject({ state: 'ligado', reason: 'não deu para desligar' });
  });
});

describe('ligar e reiniciar', () => {
  function starter(statuses: Array<{ alive: boolean; exitCode: number | null; ports: number[] }>, busy: string | null = null) {
    const launcher = {
      launch: vi.fn(async () => undefined),
      status: vi.fn(async () => statuses.shift() ?? { alive: true, exitCode: null, ports: [] }),
      kill: vi.fn(async () => undefined),
      busyPort: vi.fn(async () => busy)
    };
    const states = new ServerStates();
    const stop = { execute: vi.fn(async () => ({ expired: false, failed: [] as ReadonlyArray<string> })) };
    let clock = 0;
    const use = new StartServerUseCases({
      recipes: store([recipe]),
      launcher,
      states,
      stop,
      wait: async (ms) => void (clock += ms),
      now: () => clock
    });
    return { use, launcher, states, stop };
  }

  it('liga e considera de pé quando escuta na porta guardada', async () => {
    const h = starter([{ alive: true, exitCode: null, ports: [] }, { alive: true, exitCode: null, ports: [3333] }]);
    await h.use.start(recipe.id);
    expect(h.launcher.launch).toHaveBeenCalledWith(recipe);
    expect(h.launcher.kill).not.toHaveBeenCalled();
    expect(h.states.of(recipe.id)).toBeUndefined();
  });

  it.each([
    [[{ alive: false, exitCode: 1, ports: [] }], 'saiu com código 1'],
    [[{ alive: true, exitCode: null, ports: [3334] }], 'subiu em outra porta'],
    [[], 'não escutou em 20 s']
  ])('falha encerra o que subiu e diz o motivo (%#)', async (statuses, reason) => {
    const h = starter(statuses);
    await h.use.start(recipe.id);
    // Quem saiu sozinho fica na sessão parada, com a saída para ler.
    expect(h.launcher.kill).toHaveBeenCalledTimes(reason.startsWith('saiu') ? 0 : 1);
    expect(h.states.of(recipe.id)).toEqual({ state: 'falhou', reason });
  });

  it('porta ocupada não sobe e diz quem ocupa; segundo clique é ignorado', async () => {
    const busy = starter([], 'postgres');
    await busy.use.start(recipe.id);
    expect(busy.launcher.launch).not.toHaveBeenCalled();
    expect(busy.states.of(recipe.id)).toEqual({ state: 'falhou', reason: 'porta ocupada por postgres' });
    const h = starter([{ alive: true, exitCode: null, ports: [3333] }]);
    await Promise.all([h.use.start(recipe.id), h.use.start(recipe.id)]);
    expect(h.launcher.launch).toHaveBeenCalledTimes(1);
  });

  it('reiniciar desliga o que foi mostrado e sobe de novo; sem receita não desliga nada', async () => {
    const h = starter([{ alive: true, exitCode: null, ports: [3333] }]);
    await h.use.restart(recipe.id, { ticket: 'l1', pids: [1] });
    expect(h.stop.execute).toHaveBeenCalledWith({ ticket: 'l1', pids: [1] });
    expect(h.launcher.launch).toHaveBeenCalledTimes(1);
    await h.use.restart('ffffffff', { ticket: 'l2', pids: [1] });
    expect(h.stop.execute).toHaveBeenCalledTimes(1);
  });
});

describe('ticket do painel', () => {
  it('dois desligamentos seguidos da mesma lista valem', () => {
    const tickets = new LeftoverTickets({ attached: true, kept: 2, reusable: true });
    const ticket = tickets.issue([item(1, '/p'), item(2, '/p')]);
    expect(tickets.take(ticket, [1]).map((process) => process.pid)).toEqual([1]);
    expect(tickets.has(ticket)).toBe(true);
    expect(tickets.take(ticket, [2]).map((process) => process.pid)).toEqual([2]);
  });
});
