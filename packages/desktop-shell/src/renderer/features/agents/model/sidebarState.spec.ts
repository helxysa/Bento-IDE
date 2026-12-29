import { afterEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const fakeStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };

/** Módulo novo = app reaberto. */
async function reopen() {
  vi.resetModules();
  vi.stubGlobal('localStorage', fakeStorage);
  return import('./sidebarState');
}

afterEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

describe('estado da lateral (R89)', () => {
  it('começa aberta e lembra depois de reabrir o app', async () => {
    const first = await reopen();
    expect(first.sidebarOpen()).toBe(true);
    first.setSidebarOpen(false);
    first.setExpanded('w1', true);
    first.rememberProject('w1', 'p2');
    const second = await reopen();
    expect(second.sidebarOpen()).toBe(false);
    expect(second.isExpanded('w1')).toBe(true);
    expect(second.isExpanded('w2')).toBe(false);
    expect(second.lastProjectOf('w1')).toBe('p2');
    expect(second.lastProjectOf('w2')).toBeNull();
  });

  it('lixo ou sem localStorage caem no padrão', async () => {
    store.set('bento.sidebar.expanded', '{lixo');
    store.set('bento.sidebar.lastProject', '"texto"');
    const broken = await reopen();
    expect(broken.isExpanded('w1')).toBe(false);
    expect(broken.lastProjectOf('w1')).toBeNull();
    vi.resetModules();
    vi.stubGlobal('localStorage', undefined);
    const none = await import('./sidebarState');
    expect(none.sidebarOpen()).toBe(true);
    none.setSidebarOpen(false);
    expect(none.sidebarOpen()).toBe(false);
  });

  it('janela estreita encolhe sozinha; o botão abre sem gravar', async () => {
    const { sidebarShown } = await reopen();
    expect(sidebarShown(true, 1400, false)).toBe(true);
    expect(sidebarShown(false, 1400, false)).toBe(false);
    expect(sidebarShown(true, 1000, false)).toBe(false);
    expect(sidebarShown(false, 1000, true)).toBe(true);
  });

  it('clique no lugar onde já se está não troca nada; o resto navega sem mexer no CLI', async () => {
    const { sidebarTarget } = await reopen();
    const current = { workspaceId: 'w1', projectId: 'p1' };
    expect(sidebarTarget({ workspaceId: 'w1', projectId: null, tabId: null }, current)).toBeNull();
    expect(sidebarTarget({ workspaceId: 'w1', projectId: 'p1', tabId: null }, current)).toBeNull();
    expect(sidebarTarget({ workspaceId: 'w1', projectId: 'p1', tabId: 't2' }, current)).toEqual({ workspaceId: 'w1', projectId: 'p1', tabId: 't2', showCli: false });
    expect(sidebarTarget({ workspaceId: 'w2', projectId: null, tabId: null }, current)).toEqual({ workspaceId: 'w2', projectId: null, tabId: null, showCli: false });
  });

  it('consulta só com a lateral aberta e a janela visível', async () => {
    const { shouldPoll } = await reopen();
    expect([shouldPoll(true, false), shouldPoll(false, false), shouldPoll(true, true)]).toEqual([true, false, false]);
  });

  it('resposta de um pedido antigo não vale', async () => {
    const { latestOnly } = await reopen();
    const ask = latestOnly();
    const first = ask();
    const second = ask();
    expect([first(), second()]).toEqual([false, true]);
  });
});
