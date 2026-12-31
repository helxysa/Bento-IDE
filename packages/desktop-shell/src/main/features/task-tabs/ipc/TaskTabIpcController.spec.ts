import { describe, expect, it, vi } from 'vitest';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';

const handlers = new Map<string, (payload: unknown) => Promise<unknown>>();
vi.mock('../../../shared/ipcRespond', () => ({
  registerIpcHandler: (channel: string, handler: (payload: unknown) => Promise<unknown>) => handlers.set(channel, handler),
  fromDomainResult: (result: unknown) => result
}));
vi.mock('../infrastructure/SharedPathsLinker', () => ({ detectAutomaticShares: async () => [] }));

const { TaskTabIpcController } = await import('./TaskTabIpcController');

/** Cada troca só termina quando liberada: simula a sessão tmux que ainda vai ser criada. */
function harness() {
  const activated: string[] = [];
  const removed: string[] = [];
  const release = new Map<string, () => void>();
  const switchActiveTab = {
    execute: ({ tabId }: { tabId: string }) =>
      new Promise((resolve) => release.set(tabId, () => resolve({ ok: true, value: { activeTab: { id: tabId, workspaceDirectory: process.cwd() }, lru: { activeTabId: tabId, mountedTabIds: [tabId], evictedTabId: `velha-${tabId}` } } })))
  };
  const viewPool = { activate: (tabId: string) => activated.push(tabId), remove: (tabId: string) => removed.push(tabId), hideAll: () => undefined };
  const theiaBackend = { ensureStarted: async () => 'http://127.0.0.1:1', buildTabUrl: () => 'http://127.0.0.1:1/#/a' };
  new TaskTabIpcController({ switchActiveTab, viewPool, theiaBackend } as never).register();
  const call = (channel: string, payload?: unknown) => handlers.get(channel)!(payload);
  return { activated, removed, release, switchTo: (tabId: string) => call(TASK_TAB_IPC_CHANNELS.SWITCH, { tabId }), hide: () => call(TASK_TAB_IPC_CHANNELS.HIDE_VIEWS) };
}

describe('view da aba com trocas rápidas (R89)', () => {
  it('a resposta atrasada de um clique antigo não toma a tela, mas a view despejada sai', async () => {
    const { activated, removed, release, switchTo } = harness();
    const slow = switchTo('b');
    const last = switchTo('a');
    release.get('a')!();
    await last;
    release.get('b')!();
    await slow;
    expect(activated).toEqual(['a']);
    expect(removed).toContain('velha-b');
  });

  it('sair para a tela de Workspaces cancela a troca pendente', async () => {
    const { activated, release, switchTo, hide } = harness();
    const pending = switchTo('b');
    await hide();
    release.get('b')!();
    await pending;
    expect(activated).toEqual([]);
  });
});

describe('tag da aba', () => {
  it('o canal de tag valida o pedido e chama o use case', async () => {
    const execute = vi.fn(async () => ({ ok: true, value: null }));
    new TaskTabIpcController({ setTaskTabTag: { execute } } as never).register();
    await handlers.get(TASK_TAB_IPC_CHANNELS.SET_TAG)!({ tabId: 't1', tag: null, title: 'x' });
    expect(execute).toHaveBeenCalledWith({ tabId: 't1', tag: null, title: 'x' });
  });
});
