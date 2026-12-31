import { describe, expect, it, vi } from 'vitest';
import { TAB_LEFTOVERS_IPC_CHANNELS } from '../../../../shared/contracts/tab-leftovers-ipc';
import { TabLeftoversIpcController } from './TabLeftoversIpcController';

const handlers = new Map<string, (event: unknown, payload: unknown) => Promise<unknown>>();
vi.mock('electron', () => ({ ipcMain: { handle: (channel: string, handler: never) => handlers.set(channel, handler) } }));

describe('TabLeftoversIpcController', () => {
  it('valida o pedido antes de ler (R13)', async () => {
    const execute = vi.fn(async () => ({ ok: true, ticket: 'l1', items: [] }));
    new TabLeftoversIpcController({ execute }).register();
    const list = handlers.get(TAB_LEFTOVERS_IPC_CHANNELS.LIST) ?? (async () => null);
    expect(await list({}, { tabId: '' })).toMatchObject({ ok: false });
    expect(execute).not.toHaveBeenCalled();
    expect(await list({}, { tabId: 't1' })).toMatchObject({ ok: true, data: { ticket: 'l1' } });
  });
});
