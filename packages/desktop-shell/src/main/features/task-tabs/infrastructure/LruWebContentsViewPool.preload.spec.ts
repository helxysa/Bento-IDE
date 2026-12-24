import { describe, expect, it, vi } from 'vitest';

interface FakeView {
  url: string;
  visible: boolean;
  loading: boolean;
  closed: boolean;
}

const created: FakeView[] = [];

vi.mock('./ideWebContentsView', () => ({
  ideViewBounds: () => ({ x: 0, y: 72, width: 800, height: 600 }),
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
  it('carrega escondida, no máximo 1 por vez, e troca a anterior só depois de carregada', () => {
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
