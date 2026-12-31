import { describe, expect, it, vi } from 'vitest';
import { TAB_LEFTOVERS_IPC_CHANNELS as CHANNELS } from '../../../../shared/contracts/tab-leftovers-ipc';
import { TabLeftoversIpcController } from './TabLeftoversIpcController';

const handlers = new Map<string, (event: unknown, payload: unknown) => Promise<unknown>>();
vi.mock('electron', () => ({ ipcMain: { handle: (channel: string, handler: never) => handlers.set(channel, handler) } }));

function controller() {
  const spies = {
    list: vi.fn(async () => ({ ok: true, ticket: 'l1', items: [] })),
    servers: vi.fn(async () => ({ ok: true, ticket: 'l2', projectName: 'p', readAt: '', items: [] })),
    consumption: vi.fn(async () => ({ parts: [], totalBytes: 0, freeRamBytes: 1, ramBytes: 2, dockerAvailable: true })),
    stop: vi.fn(async () => ({ expired: false, failed: [] })),
    start: vi.fn(async () => undefined),
    restart: vi.fn(async () => undefined),
    forget: vi.fn(async () => undefined)
  };
  new TabLeftoversIpcController({
    list: { execute: spies.list },
    servers: { execute: spies.servers },
    consumption: { execute: spies.consumption },
    stop: { execute: spies.stop },
    launch: { start: spies.start, restart: spies.restart },
    recipes: { remove: spies.forget }
  }).register();
  const call = (channel: string, payload: unknown) => (handlers.get(channel) ?? (async () => null))({}, payload);
  return { spies, call };
}

describe('TabLeftoversIpcController', () => {
  it.each([
    [CHANNELS.LIST, { tabId: '' }],
    [CHANNELS.SERVERS, { workspaceId: 'w', projectId: 'p' }],
    [CHANNELS.CONSUMPTION, { workspaceId: 'w' }],
    [CHANNELS.STOP, { ticket: 'l1', pids: [-1] }],
    [CHANNELS.START, { id: '../x' }],
    [CHANNELS.RESTART, { id: 'abc', ticket: 'l1' }],
    [CHANNELS.FORGET, { id: 'abc', extra: 1 }]
  ])('valida o pedido antes de agir (R13): %s', async (channel, payload) => {
    const h = controller();
    expect(await h.call(channel, payload)).toMatchObject({ ok: false });
    expect(Object.values(h.spies).every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it('repassa o pedido válido', async () => {
    const h = controller();
    expect(await h.call(CHANNELS.LIST, { tabId: 't1' })).toMatchObject({ ok: true, data: { ticket: 'l1' } });
    await h.call(CHANNELS.SERVERS, { workspaceId: 'w', projectId: 'p', open: true });
    await h.call(CHANNELS.CONSUMPTION, { workspaceId: 'w', projectId: 'p' });
    await h.call(CHANNELS.STOP, { ticket: 'l2', pids: [1] });
    await h.call(CHANNELS.START, { id: 'abc' });
    await h.call(CHANNELS.RESTART, { id: 'abc', ticket: 'l2', pids: [1] });
    await h.call(CHANNELS.FORGET, { id: 'abc' });
    expect(h.spies.servers).toHaveBeenCalledWith({ workspaceId: 'w', projectId: 'p', open: true });
    expect(h.spies.consumption).toHaveBeenCalledWith({ workspaceId: 'w', projectId: 'p' });
    expect(h.spies.stop).toHaveBeenCalledWith({ ticket: 'l2', pids: [1] });
    expect(h.spies.start).toHaveBeenCalledWith('abc');
    expect(h.spies.restart).toHaveBeenCalledWith('abc', { ticket: 'l2', pids: [1] });
    expect(h.spies.forget).toHaveBeenCalledWith('abc');
  });
});
