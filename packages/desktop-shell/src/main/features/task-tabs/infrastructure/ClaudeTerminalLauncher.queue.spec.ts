import { describe, expect, it } from 'vitest';
import { ClaudeTerminalLauncher } from './ClaudeTerminalLauncher';

describe('pedidos simultâneos da mesma aba (Central de Agentes + entrar na aba)', () => {
  it('um de cada vez: a sessão com o Claude parado é recriada uma vez só', async () => {
    let claudeUp = false;
    const killed: string[] = [];
    const launcher = new ClaudeTerminalLauncher({
      terminalGateway: { ensureSession: async () => void (claudeUp = true), killSession: async (name) => void killed.push(name) },
      sessionExists: async () => true,
      isClaudeRunning: async () => claudeUp,
      socketPath: '/run/bento.sock',
      findClaudeBinary: async () => '/usr/bin/claude',
      getActiveAccount: async () => null
    });
    const tab = { tabId: 't1', index: 1, portOffset: 0, tmuxSessionName: 'bento_alfa_1', workspaceDirectory: process.cwd() };
    await Promise.all([launcher.prepare(tab), launcher.prepare(tab)]);
    expect(killed).toHaveLength(1);
  });
});
