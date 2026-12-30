import { afterEach, describe, expect, it, vi } from 'vitest';

interface FakeView {
  visible: boolean;
  loading: boolean;
  closed: boolean;
  throttling: boolean;
  url: string;
  bounds: number;
  focused: number;
  gainFocus: () => void;
  loseFocus: () => void;
}

const created: FakeView[] = [];
/** Ordem de desenho: o último fica por cima. */
let stack: unknown[] = [];
const handles = new Map<unknown, FakeView>();

vi.mock('./ideWebContentsView', () => ({
  ideViewBounds: (_content: unknown, right: number, left: number) => ({ x: left, y: 72, width: 800 - left - right, height: 600 }),
  createIdeWebContentsView: () => {
    const state: FakeView = { visible: true, loading: true, closed: false, throttling: true, url: '', bounds: 0, focused: 0, gainFocus: () => undefined, loseFocus: () => undefined };
    created.push(state);
    const view = {
      setVisible: (visible: boolean) => (state.visible = visible),
      setBounds: (bounds: { x: number; width: number }) => (state.bounds = bounds.x * 1000 + bounds.width),
      webContents: {
        on: (event: string, handler: () => void) => {
          if (event === 'focus') {
            state.gainFocus = handler;
          }
          if (event === 'blur') {
            state.loseFocus = handler;
          }
        },
        focus: () => void state.focused++,
        isLoading: () => state.loading,
        isDestroyed: () => state.closed,
        close: () => (state.closed = true),
        getTitle: () => '',
        setBackgroundThrottling: (value: boolean) => (state.throttling = value),
        executeJavaScript: () => Promise.resolve(),
        loadURL: (url: string) => ((state.url = url), Promise.resolve())
      }
    };
    handles.set(view, state);
    return view;
  }
}));

const { LruWebContentsViewPool, PRELOAD_DEADLINE_MS } = await import('./LruWebContentsViewPool');

function poolWithWindow() {
  created.length = 0;
  stack = [];
  const remove = (view: unknown) => (stack = stack.filter((item) => item !== view));
  const pool = new LruWebContentsViewPool();
  pool.attachToWindow({
    on: () => undefined,
    isDestroyed: () => false,
    getContentBounds: () => ({ width: 800, height: 672 }),
    contentView: {
      addChildView: (view: unknown, index?: number) => {
        remove(view);
        stack.splice(index ?? stack.length, 0, view);
      },
      removeChildView: remove
    },
    isFocused: () => true,
    webContents: { on: () => undefined, send: () => undefined }
  } as never);
  return pool;
}

const lru = (tabId: string) => ({ activeTabId: tabId, mountedTabIds: [tabId], evictedTabId: null });
const order = () => stack.map((view) => created.indexOf(handles.get(view)!));

afterEach(() => vi.useRealTimers());

describe('pré-carga atrás da view ativa', () => {
  it('monta visível por baixo, sem limitação de segundo plano', () => {
    const pool = poolWithWindow();
    pool.activate('a', 'u', lru('a'));
    pool.preload('b', 'u');
    expect(created[1]).toMatchObject({ visible: true, throttling: false });
    expect(order()).toEqual([1, 0]);
  });

  it('sem view ativa (tela de Workspaces) continua escondida', () => {
    const pool = poolWithWindow();
    pool.preload('a', 'u');
    expect(created[0]).toMatchObject({ visible: false, throttling: true });
  });

  it('com modal aberto continua escondida; cobrir esconde a que estava atrás', () => {
    const pool = poolWithWindow();
    pool.activate('a', 'u', lru('a'));
    pool.preload('b', 'u');
    pool.setCovered(true);
    expect(created.map((view) => view.visible)).toEqual([false, false]);
    pool.setCovered(false);
    expect(created.map((view) => view.visible)).toEqual([true, true]);
    expect(order()).toEqual([1, 0]);
  });

  it('sair da IDE ou fechar a aba ativa esconde a pré-carregada', () => {
    const hidden = poolWithWindow();
    hidden.activate('a', 'u', lru('a'));
    hidden.preload('b', 'u');
    hidden.hideAll();
    expect(created.map((view) => view.visible)).toEqual([false, false]);
    const closed = poolWithWindow();
    closed.activate('a', 'u', lru('a'));
    closed.preload('b', 'u');
    closed.remove('a');
    expect(created[1]?.visible).toBe(false);
  });

  it('ativar a pré-carregada a traz para cima e deixa só ela visível', () => {
    const pool = poolWithWindow();
    pool.activate('a', 'u', lru('a'));
    pool.preload('b', 'u');
    pool.activate('b', 'u', lru('b'));
    expect(order()).toEqual([0, 1]);
    expect(created.map((view) => view.visible)).toEqual([false, true]);
  });

  it('acompanha o tamanho da ativa: lateral ou chat abertos depois não a deixam sobrar pelas bordas', () => {
    const pool = poolWithWindow();
    pool.activate('a', 'a', lru('a'));
    pool.preload('b', 'b');
    pool.setLeftInset(224);
    pool.setRightInset(300);
    expect(created[1]!.bounds).toBe(created[0]!.bounds);
  });

  it('a que carrega por baixo devolve o foco à aba em que se digita; ativada, fica com ele', () => {
    vi.useFakeTimers();
    const pool = poolWithWindow();
    pool.activate('a', 'a', lru('a'));
    pool.preload('b', 'b');
    const steal = () => {
      created[0]!.loseFocus();
      created[1]!.gainFocus();
      vi.advanceTimersByTime(1);
    };
    steal();
    expect(created[0]!.focused).toBe(1);
    pool.activate('b', 'b', lru('b'));
    steal();
    expect(created[0]!.focused).toBe(1);
  });

  it('a limitação volta quando a view avisa que ficou pronta, ou no prazo', () => {
    vi.useFakeTimers();
    const ready = poolWithWindow();
    ready.activate('a', 'u', lru('a'));
    ready.preload('b', 'u');
    ready.markReady('b');
    expect(created[1]?.throttling).toBe(true);
    const slow = poolWithWindow();
    slow.activate('a', 'u', lru('a'));
    slow.preload('b', 'u');
    vi.advanceTimersByTime(PRELOAD_DEADLINE_MS);
    expect(created[1]?.throttling).toBe(true);
  });

  it('canPreload: não com outra pré-carga ainda carregando, nem de view já viva', () => {
    const pool = poolWithWindow();
    pool.activate('a', 'u', lru('a'));
    expect(pool.canPreload()).toBe(true);
    pool.preload('b', 'u');
    expect(pool.canPreload()).toBe(false);
    created[1]!.loading = false;
    expect(pool.canPreload()).toBe(true);
  });

  it('ativar, fechar e esconder mudam a geração: pré-carga pedida antes fica velha', () => {
    const pool = poolWithWindow();
    const seen = [pool.generation];
    pool.activate('a', 'u', lru('a'));
    seen.push(pool.generation);
    pool.remove('a');
    seen.push(pool.generation);
    pool.hideAll();
    seen.push(pool.generation);
    expect(new Set(seen).size).toBe(4);
  });
});

type Pool = InstanceType<typeof LruWebContentsViewPool>;
const IDS = ['a', 'b', 'c', 'd'];
const STEPS: ReadonlyArray<(pool: Pool, id: string, other: string, covered: { on: boolean }) => void> = [
  (pool, id) => pool.activate(id, id, lru(id)),
  (pool, id, other) => pool.activate(id, id, { activeTabId: id, mountedTabIds: [id], evictedTabId: other }),
  (pool, id) => void pool.preload(id, id),
  (pool, id) => pool.remove(id),
  (pool) => pool.hideAll(),
  (pool, _id, _other, covered) => pool.setCovered((covered.on = !covered.on)),
  (pool, id) => pool.markReady(id),
  () => created.forEach((view) => (view.loading = false)),
  (pool, _id, _other, covered) => pool.setLeftInset(covered.on ? 0 : 224),
  (pool, id) => pool.setRightInset(id === 'a' ? 300 : 0)
];

/** Só a ativa e, por baixo dela, uma pré-carga podem estar visíveis; coberto ou fora da IDE, nada. */
function broken(pool: Pool, covered: boolean): string | null {
  const shown = stack.map((view) => handles.get(view)!).filter((view) => !view.closed && view.visible);
  if (covered || pool.activeTab === null) {
    return shown.length === 0 ? null : 'view à vista com a tela coberta ou fora da IDE';
  }
  if (shown.length > 2 || shown.at(-1)?.url !== pool.activeTab) {
    return `em cima deveria estar ${pool.activeTab}: ${shown.map((view) => view.url).join(',')}`;
  }
  if (shown.some((view) => view.bounds !== shown.at(-1)!.bounds)) {
    return 'a de baixo sobra pelas bordas da ativa';
  }
  const alive = created.filter((view) => !view.closed).map((view) => view.url);
  return alive.length !== new Set(alive).size ? 'view repetida' : null;
}

/** Aleatório com semente: nenhuma sequência pode mostrar o que não deve. */
describe('pool: invariantes em sequências aleatórias', () => {
  it('200 sementes de 80 passos', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const pool = poolWithWindow();
      let state = seed;
      const random = (n: number) => (state = (state * 16807) % 2147483647) % n;
      const covered = { on: false };
      const log: string[] = [];
      for (let step = 0; step < 80; step++) {
        const [action, id, other] = [random(STEPS.length), IDS[random(IDS.length)]!, IDS[random(IDS.length)]!];
        log.push(`${action}:${id}:${other}`);
        STEPS[action]!(pool, id, other, covered);
        expect(broken(pool, covered.on), `semente ${seed}: ${log.join(' ')}`).toBeNull();
      }
    }
  });
});
