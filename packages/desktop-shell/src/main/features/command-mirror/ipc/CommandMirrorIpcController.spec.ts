import { describe, expect, it, vi } from 'vitest';
import { closeFor, mirrorStateFor } from './CommandMirrorIpcController';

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
});
