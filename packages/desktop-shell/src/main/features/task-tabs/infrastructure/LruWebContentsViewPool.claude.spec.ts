import { describe, expect, it, vi } from 'vitest';

interface FakeView {
  url: string;
  visible: boolean;
  loading: boolean;
  closed: boolean;
  scripts: string[];
  reload: () => void;
}

const created: FakeView[] = [];

vi.mock('./ideWebContentsView', () => ({
  ideViewBounds: () => ({ x: 0, y: 72, width: 800, height: 600 }),
  createIdeWebContentsView: () => {
    const state: FakeView = { url: '', visible: true, loading: true, closed: false, scripts: [], reload: () => undefined };
    created.push(state);
    return {
      setVisible: (visible: boolean) => (state.visible = visible),
      setBounds: () => undefined,
      webContents: {
        on: (event: string, handler: () => void) => void (event === 'did-finish-load' && (state.reload = handler)),
        executeJavaScript: (script: string) => Promise.resolve(void state.scripts.push(script)),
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

describe('LruWebContentsViewPool: painel do CLI', () => {
  it('aba hibernada: o pedido espera a view carregar, com o reinício uma vez só (M6/M8)', async () => {
    created.length = 0;
    const pool = poolWithWindow();
    expect(await pool.setClaudeTerminal({ tabId: 'a', visible: true, widthPx: 400, restart: true })).toBe(true);
    pool.activate('a', 'http://a', lru('a'));
    created[0]!.reload();
    created[0]!.reload();
    expect(created[0]!.scripts.map((script) => script.includes('restart'))).toEqual([true, false]);
  });

  it('CLI fechado na tela não volta quando a view recarrega (M2)', async () => {
    created.length = 0;
    const pool = poolWithWindow();
    pool.activate('a', 'http://a', lru('a'));
    await pool.setClaudeTerminal({ tabId: 'a', visible: true, widthPx: 400 });
    pool.forgetClaude('a');
    created[0]!.reload();
    expect(created[0]!.scripts).toHaveLength(1);
  });

  it('Theia recarregado recebe o estado de novo, sem repetir o reinício (M4)', async () => {
    created.length = 0;
    const pool = poolWithWindow();
    pool.activate('a', 'http://a', lru('a'));
    expect(await pool.setClaudeTerminal({ tabId: 'a', visible: true, widthPx: 400, restart: true })).toBe(true);
    created[0]!.reload();
    expect(created[0]!.scripts).toHaveLength(2);
    expect(created[0]!.scripts[1]).toContain('"visible":true');
    expect(created[0]!.scripts[1]).not.toContain('restart');
  });
});
