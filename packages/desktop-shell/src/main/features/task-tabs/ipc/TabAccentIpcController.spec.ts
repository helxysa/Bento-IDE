import { describe, expect, it, vi } from 'vitest';
import { TabAccentIpcController } from './TabAccentIpcController';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));

describe('cor da aba enviada para a view', () => {
  it('manda o rgba da cor; recusa cor fora da lista', async () => {
    const setAccent = vi.fn(async () => undefined);
    const controller = new TabAccentIpcController({ setAccent });
    expect(await controller.set({ tabId: 't1', color: 'azul' })).toEqual({ ok: true, data: undefined });
    expect(setAccent).toHaveBeenCalledWith('t1', 'rgba(96,165,250,0.7)');
    expect((await controller.set({ tabId: 't1', color: 'xadrez' })).ok).toBe(false);
    expect(setAccent).toHaveBeenCalledTimes(1);
  });
});
