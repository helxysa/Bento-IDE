import { describe, expect, it } from 'vitest';
import { type TaskTabDto } from '@bento/core-domain';
import { TabViewPreloadIpcController, type TabViewPreloadDeps } from './TabViewPreloadIpcController';

function setup(overrides: Partial<TabViewPreloadDeps> = {}) {
  const preloaded: string[] = [];
  const deps: TabViewPreloadDeps = {
    preloadTabView: {
      execute: async (input) => (input.isWarm('t1') ? null : ({ id: 't1', workspaceDirectory: '/repo' } as TaskTabDto))
    },
    theiaBackend: { ensureStarted: async () => 'http://127.0.0.1:4100', buildTabUrl: (base, dir) => `${base}/#${dir}` },
    viewPool: {
      generation: 0,
      canPreload: () => true,
      hasView: () => false,
      preload: (tabId, url) => {
        preloaded.push(`${tabId} ${url}`);
        return true;
      }
    },
    memoryAllowsPreload: () => true,
    ...overrides
  };
  return { controller: new TabViewPreloadIpcController(deps), preloaded };
}

describe('TabViewPreloadIpcController', () => {
  it('pré-carrega a aba escolhida pelo use case na URL do Theia', async () => {
    const { controller, preloaded } = setup();
    expect(await controller.preload({ projectId: 'p1' })).toBe(true);
    expect(preloaded).toEqual(['t1 http://127.0.0.1:4100/#/repo']);
  });

  it('nunca com memória apertada, nem para view já quente', async () => {
    const tight = setup({ memoryAllowsPreload: () => false });
    expect(await tight.controller.preload({ projectId: 'p1' })).toBe(false);
    const warm = setup({ viewPool: { generation: 0, canPreload: () => true, hasView: () => true, preload: () => true } });
    expect(await warm.controller.preload({ projectId: 'p1' })).toBe(false);
    expect([...tight.preloaded, ...warm.preloaded]).toEqual([]);
  });

  it('pool ocupado: nem cria sessão tmux', async () => {
    let asked = 0;
    const { controller } = setup({
      preloadTabView: { execute: async () => (asked++, null) },
      viewPool: { generation: 0, canPreload: () => false, hasView: () => false, preload: () => true }
    });
    expect(await controller.preload({ projectId: 'p1' })).toBe(false);
    expect(asked).toBe(0);
  });

  it('troca de aba ou fechamento durante a espera cancela a pré-carga', async () => {
    let generation = 0;
    const loaded: string[] = [];
    const { controller } = setup({
      viewPool: { get generation() { return generation; }, canPreload: () => true, hasView: () => false, preload: (id) => (loaded.push(id), true) },
      theiaBackend: { ensureStarted: async () => (generation++, 'http://127.0.0.1:4100'), buildTabUrl: (base, dir) => `${base}/#${dir}` }
    });
    expect(await controller.preload({ projectId: 'p1' })).toBe(false);
    expect(loaded).toEqual([]);
  });

  it('vale o último pedido: o mais antigo, que demora mais, não carrega', async () => {
    const release: Array<() => void> = [];
    const loaded: string[] = [];
    const { controller } = setup({
      preloadTabView: { execute: (input) => new Promise((resolve) => release.push(() => resolve({ id: input.preferredTabId, workspaceDirectory: '/repo' } as TaskTabDto))) },
      viewPool: { generation: 0, canPreload: () => true, hasView: () => false, preload: (id) => (loaded.push(id), true) }
    });
    const first = controller.preload({ projectId: 'p1', preferredTabId: 'a' });
    const second = controller.preload({ projectId: 'p1', preferredTabId: 'b' });
    release[1]!();
    expect(await second).toBe(true);
    release[0]!();
    expect(await first).toBe(false);
    expect(loaded).toEqual(['b']);
  });

  it('backend ou tmux falhando: o erro sobe e nada é montado', async () => {
    const backend = setup({ theiaBackend: { ensureStarted: async () => Promise.reject(new Error('caído')), buildTabUrl: () => '' } });
    await expect(backend.controller.preload({ projectId: 'p1' })).rejects.toThrow('caído');
    const tmux = setup({ preloadTabView: { execute: async () => Promise.reject(new Error('sem tmux')) } });
    await expect(tmux.controller.preload({ projectId: 'p1' })).rejects.toThrow('sem tmux');
    expect([...backend.preloaded, ...tmux.preloaded]).toEqual([]);
  });

  it('payload inválido é recusado (zod)', async () => {
    const { controller } = setup();
    await expect(controller.preload({ projectId: '' })).rejects.toThrow();
  });
});
