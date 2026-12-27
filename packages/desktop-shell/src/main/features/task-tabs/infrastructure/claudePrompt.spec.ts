import os from 'node:os';
import { describe, expect, it } from 'vitest';
import { type PosixSession, posixSession } from '@bento/test-support';
import { ClaudeTerminalLauncher } from './ClaudeTerminalLauncher';

const TAB = { tabId: 'tab-1', tmuxSessionName: 'bento_proj_1_ab12', workspaceDirectory: os.tmpdir(), index: 1, portOffset: 0 };

/** `open`: a sessão do Claude já existe; `running`: o Claude ainda roda nela. */
function setup({ open, running = open }: { readonly open: boolean; readonly running?: boolean }) {
  const calls: PosixSession[] = [];
  let exists = open;
  const launcher = new ClaudeTerminalLauncher({
    terminalGateway: {
      ensureSession: async (request) => void calls.push(posixSession(request)),
      killSession: async () => {
        exists = false;
      }
    },
    sessionExists: async () => exists,
    isClaudeRunning: async () => running,
    socketPath: '/run/bento.sock',
    findClaudeBinary: async () => '/usr/bin/claude',
    getActiveAccount: async () => null
  });
  return { launcher, calls, stillOpen: () => exists };
}

describe('pedido que chega ao Claude da aba (comentário da Revisão)', () => {
  it('Claude aberto: vai como colagem, sem Enter, e o trecho de código não consegue fechar a colagem nem virar tecla', async () => {
    const { launcher, calls } = setup({ open: true });
    const launch = await launcher.prepare(TAB, false, false, 'linha 1\r\n\tação\u001b[201~\r2\u0003\u009b');
    expect(launch.paste).toBe('\u001b[200~linha 1\n\tação[201~\n2\u001b[201~');
    expect(calls[0]?.command).not.toContain('linha 1');
  });

  it('Claude fechado: abre já com o pedido, também quando volta à conversa; se ela sumiu, a nova não o repete sozinha', async () => {
    const exited = setup({ open: true, running: false });
    expect((await exited.launcher.prepare(TAB, false, false, 'ajuste')).paste).toBeUndefined();
    expect(exited.calls[0]?.command).toMatch(/^'\/usr\/bin\/claude' 'ajuste' /);

    const back = setup({ open: false });
    await back.launcher.prepare(TAB, true, true, 'ajuste');
    expect(back.calls[0]?.command).toMatch(/^'\/usr\/bin\/claude' 'ajuste' '--continue' /);
    expect(back.calls[0]?.command?.split("'ajuste'")).toHaveLength(2);
  });

  it('grande demais para abrir junto: avisa sem encerrar nem abrir nada; com o Claude aberto, passa inteiro', async () => {
    const long = 'x'.repeat(8001);
    const exited = setup({ open: true, running: false });
    await expect(exited.launcher.prepare(TAB, false, false, long)).rejects.toThrow('Abra o Claude');
    expect([exited.calls, exited.stillOpen()]).toEqual([[], true]);
    expect((await setup({ open: true }).launcher.prepare(TAB, false, false, long)).paste).toContain(long);
  });
});
