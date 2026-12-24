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
    const warm = setup({ viewPool: { hasView: () => true, preload: () => true } });
    expect(await warm.controller.preload({ projectId: 'p1' })).toBe(false);
    expect([...tight.preloaded, ...warm.preloaded]).toEqual([]);
  });

  it('payload inválido é recusado (zod)', async () => {
    const { controller } = setup();
    await expect(controller.preload({ projectId: '' })).rejects.toThrow();
  });
});
