import { describe, expect, it } from 'vitest';
import { ClaudeTerminalLauncher } from './ClaudeTerminalLauncher';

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
    const tab = { tabId: 't1', tmuxSessionName: 'bento_proj_1_ab12', workspaceDirectory: process.cwd(), index: 1, portOffset: 0 };
    await launcher.prepare(tab);
    await launcher.prepare(tab, true);
    expect(order).toEqual(['soltou t1', 'matou']);
  });
});
