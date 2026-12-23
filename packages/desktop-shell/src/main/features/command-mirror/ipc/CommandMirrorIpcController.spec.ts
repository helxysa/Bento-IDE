import { describe, expect, it, vi } from 'vitest';
import { closeFor, historyFor, historyOutputFor, mirrorStateFor } from './CommandMirrorIpcController';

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
});
