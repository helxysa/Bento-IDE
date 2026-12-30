import { describe, expect, it, vi } from 'vitest';

interface FakeView {
  url: string;
  visible: boolean;
  loading: boolean;
  closed: boolean;
}

const created: FakeView[] = [];
const insets: Array<[number, number]> = [];

vi.mock('./ideWebContentsView', () => ({
  ideViewBounds: (_content: unknown, right: number, left: number) => (insets.push([right, left]), { x: 0, y: 72, width: 800, height: 600 }),
  createIdeWebContentsView: () => {
    const state: FakeView = { url: '', visible: true, loading: true, closed: false };
    created.push(state);
    return {
      setVisible: (visible: boolean) => (state.visible = visible),
      setBounds: () => undefined,
      webContents: {
        on: () => undefined,
        isLoading: () => state.loading,
        isDestroyed: () => state.closed,
        close: () => (state.closed = true),
        getTitle: () => '',
        setBackgroundThrottling: () => undefined,
        loadURL: (url: string) => {
          state.url = url;
          return Promise.resolve();
        }
      }
    };
  }
}));

const { LruWebContentsViewPool } = await import('./LruWebContentsViewPool');

function poolWithWindow() {
  const pool = new LruWebContentsViewPool();
  const window = {
    on: () => undefined,
    isDestroyed: () => false,
    getContentBounds: () => ({ width: 800, height: 672 }),
    contentView: { addChildView: () => undefined, removeChildView: () => undefined },
    webContents: { on: () => undefined, send: () => undefined }
  };
  pool.attachToWindow(window as never);
  return pool;
}

const lru = (tabId: string) => ({ activeTabId: tabId, mountedTabIds: [tabId], evictedTabId: null });

describe('LruWebContentsViewPool.preload', () => {
  it('sem aba à vista carrega escondida, no máximo 1 por vez, e troca a anterior só depois de carregada', () => {
    created.length = 0;
    const pool = poolWithWindow();
    expect(pool.preload('a', 'http://127.0.0.1:1/#/a')).toBe(true);
    expect(created[0]?.visible).toBe(false);
    // A primeira ainda carrega: a segunda é recusada.
    expect(pool.preload('b', 'http://127.0.0.1:1/#/b')).toBe(false);
    created[0]!.loading = false;
    expect(pool.preload('b', 'http://127.0.0.1:1/#/b')).toBe(true);
    expect(created[0]?.closed).toBe(true);
    expect(pool.hasView('a')).toBe(false);
  });

  it('ativar a aba pré-carregada reusa a view; ativar outra descarta a pré-carga', () => {
    created.length = 0;
    const pool = poolWithWindow();
    pool.preload('a', 'http://127.0.0.1:1/#/a');
    pool.activate('a', 'http://127.0.0.1:1/#/a', lru('a'));
    expect(created).toHaveLength(1);
    expect(created[0]?.visible).toBe(true);
    created[0]!.loading = false;
    pool.preload('b', 'http://127.0.0.1:1/#/b');
    pool.activate('c', 'http://127.0.0.1:1/#/c', lru('c'));
    expect(pool.hasView('b')).toBe(false);
    expect(pool.hasView('a')).toBe(true);
  });

  it('aba com view já viva não é pré-carregada de novo', () => {
    created.length = 0;
    const pool = poolWithWindow();
    pool.activate('a', 'http://127.0.0.1:1/#/a', lru('a'));
    expect(pool.preload('a', 'http://127.0.0.1:1/#/a')).toBe(false);
    expect(created).toHaveLength(1);
  });
});

/** Cenário O3 da matriz: trocar de aba (Alt+número) com um modal aberto. */
describe('LruWebContentsViewPool: view coberta', () => {
  it('ativar outra aba não mostra a view por cima do modal; liberar mostra a ativa', async () => {
    created.length = 0;
    const pool = poolWithWindow();
    pool.activate('a', 'http://a', lru('a'));
    pool.setCovered(true);
    pool.activate('b', 'http://b', lru('b'));
    expect(created.map((view) => view.visible)).toEqual([false, false]);
    await expect(pool.callIde('b', 'startEdit', {})).rejects.toThrow('por cima do IDE');
    pool.setCovered(false);
    expect(created.map((view) => view.visible)).toEqual([false, true]);
  });
});

/** Cenário O8: voltar para Workspaces com um overlay aberto. */
describe('LruWebContentsViewPool: sair da IDE coberta', () => {
  it('não sobra view na tela, nem quando a cobertura é liberada depois', () => {
    created.length = 0;
    const pool = poolWithWindow();
    pool.activate('a', 'http://a', lru('a'));
    pool.setCovered(true);
    pool.hideAll();
    pool.setCovered(false);
    expect(created.map((view) => view.visible)).toEqual([false]);
  });
});

describe('LruWebContentsViewPool: recuos', () => {
  it('recarregar a UI do Bento zera o recuo do chat e o da lateral', () => {
    insets.length = 0;
    let reload: () => void = () => undefined;
    const pool = new LruWebContentsViewPool();
    pool.attachToWindow({
      on: () => undefined,
      isDestroyed: () => false,
      getContentBounds: () => ({ width: 800, height: 672 }),
      contentView: { addChildView: () => undefined, removeChildView: () => undefined },
      webContents: { on: (_event: string, listener: () => void) => (reload = listener), send: () => undefined }
    } as never);
    pool.setRightInset(300);
    pool.setLeftInset(224);
    reload();
    pool.preload('z', 'http://127.0.0.1:1/#/z');
    expect(insets.at(-1)).toEqual([0, 0]);
  });
});
