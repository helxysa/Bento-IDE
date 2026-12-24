import { describe, expect, it, vi } from 'vitest';
import { autoRestartFor, closeFor, historyFor, historyOutputFor, mirrorStateFor, rerunFor } from './CommandMirrorIpcController';

function deps(tabId: string | null) {
  const close = vi.fn(async () => 1);
  return {
    close,
    deps: {
      mirror: { list: async () => [{ sessionName: 'bento_a_1_x_cmd1', title: 'npm install' }], close },
      tabIdForWebContents: () => tabId,
      socketPath: '/run/bento.sock'
    }
  };
}

describe('CommandMirrorIpcController', () => {
  it('a aba vem do remetente: view desconhecida não vê nem fecha nada', async () => {
    const unknown = deps(null);
    expect(await mirrorStateFor(unknown.deps, 7)).toEqual({ ok: true, data: null });
    expect(await closeFor(unknown.deps, 7, null)).toEqual({ ok: true, data: 0 });
    expect(unknown.close).not.toHaveBeenCalled();
  });

  it('lista e fecha só da aba do remetente; nome fora do padrão é recusado', async () => {
    const known = deps('tab-1');
    expect(await mirrorStateFor(known.deps, 7)).toEqual({ ok: true, data: { socketPath: '/run/bento.sock', sessions: [{ sessionName: 'bento_a_1_x_cmd1', title: 'npm install' }] } });
    await closeFor(known.deps, 7, 'bento_a_1_x_cmd1');
    await closeFor(known.deps, 7, null);
    await closeFor(known.deps, 7, 'rm -rf /; x');
    expect(known.close.mock.calls).toEqual([['tab-1', 'bento_a_1_x_cmd1'], ['tab-1', null]]);
  });

  it('histórico só da aba do remetente; id fora do formato não lê nada', async () => {
    const id = '0f8e7d6c-1234-4abc-9def-001122334455';
    const output = vi.fn(async (tabId: string, entryId: string) => `${tabId}:${entryId}`);
    const history = { list: async (tabId: string) => [{ id, startedAt: 1, command: tabId, cwd: '/a', status: 'ok' as const, exitCode: 0, durationMs: 5, truncated: false }], output };
    const known = { ...deps('tab-1').deps, history };
    expect(await historyFor(known, 7)).toMatchObject({ ok: true, data: [{ command: 'tab-1' }] });
    expect(await historyOutputFor(known, 7, id)).toEqual({ ok: true, data: `tab-1:${id}` });
    expect(await historyOutputFor(known, 7, '../../etc/passwd')).toEqual({ ok: true, data: null });
    const unknown = { ...deps(null).deps, history };
    expect(await historyFor(unknown, 7)).toEqual({ ok: true, data: [] });
    expect(await historyOutputFor(unknown, 7, id)).toEqual({ ok: true, data: null });
    expect(output).toHaveBeenCalledTimes(1);
  });

  it('"Rodar de novo" e "Religar sozinho" só na aba do remetente, com id e payload validados', async () => {
    const id = '0f8e7d6c-1234-4abc-9def-001122334455';
    const record = { id, startedAt: 1, command: 'npm run dev', cwd: '/a', status: 'desligado' as const, exitCode: null, durationMs: 0, truncated: false };
    const entry = vi.fn(async (tabId: string, entryId: string) => (tabId === 'tab-1' && entryId === id ? record : null));
    const setAutoRestart = vi.fn(async () => true);
    const rerun = vi.fn(async () => true);
    const history = { list: async () => [], output: async () => null, entry, setAutoRestart };
    const known = { ...deps('tab-1').deps, history, rerunner: { rerun } };
    expect(await rerunFor(known, 7, id)).toEqual({ ok: true, data: true });
    expect(rerun).toHaveBeenCalledWith('tab-1', record);
    expect(await rerunFor(known, 7, '0f8e7d6c-1234-4abc-9def-000000000000')).toEqual({ ok: true, data: false });
    expect(await rerunFor(known, 7, 'rm -rf /')).toEqual({ ok: true, data: false });
    expect(await autoRestartFor(known, 7, { entryId: id, on: true })).toEqual({ ok: true, data: true });
    expect(await autoRestartFor(known, 7, { entryId: id, on: 'sim' })).toEqual({ ok: true, data: false });
    expect(setAutoRestart.mock.calls).toEqual([['tab-1', id, true]]);
    const unknown = { ...deps(null).deps, history, rerunner: { rerun } };
    expect(await rerunFor(unknown, 7, id)).toEqual({ ok: true, data: false });
    expect(await autoRestartFor(unknown, 7, { entryId: id, on: true })).toEqual({ ok: true, data: false });
    expect(rerun).toHaveBeenCalledTimes(1);
  });
});
