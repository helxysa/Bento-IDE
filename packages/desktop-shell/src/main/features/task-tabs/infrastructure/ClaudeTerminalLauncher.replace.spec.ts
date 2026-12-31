import { describe, expect, it } from 'vitest';
import { ClaudeTerminalLauncher } from './ClaudeTerminalLauncher';

const TAB = { tabId: 't1', tmuxSessionName: 'bento_proj_1_ab12', workspaceDirectory: process.cwd(), index: 1, portOffset: 0 };

describe('ClaudeTerminalLauncher: recriar a sessão', () => {
  it('avisa quem está anexado antes de matar a sessão', async () => {
    const order: string[] = [];
    const launcher = new ClaudeTerminalLauncher({
      terminalGateway: { ensureSession: async () => undefined, killSession: async () => void order.push('matou') },
      socketPath: '/run/bento.sock',
      findClaudeBinary: async () => '/usr/bin/claude',
      getActiveAccount: async () => null
    });
    launcher.onBeforeReplace(async (tabId) => void order.push(`soltou ${tabId}`));
    await launcher.prepare(TAB);
    await launcher.prepare(TAB, true);
    expect(order).toEqual(['soltou t1', 'matou']);
  });

  it('sem conseguir ver se o Claude ainda roda, a sessão fica: pode ter um trabalhando nela', async () => {
    const killed: string[] = [];
    const launcher = new ClaudeTerminalLauncher({
      terminalGateway: { ensureSession: async () => undefined, killSession: async (name) => void killed.push(name) },
      sessionExists: async () => true,
      isClaudeRunning: () => Promise.reject(new Error('sem resposta')),
      socketPath: '/run/bento.sock',
      findClaudeBinary: async () => '/usr/bin/claude',
      getActiveAccount: async () => null
    });
    await launcher.prepare(TAB);
    expect(killed).toEqual([]);
  });
});
