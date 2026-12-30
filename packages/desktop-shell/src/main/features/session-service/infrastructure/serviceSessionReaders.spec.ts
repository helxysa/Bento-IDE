import { describe, expect, it } from 'vitest';
import { type RunningProcess } from '../../../shared/runningProcesses';
import { ServiceClaudeSessionReader } from './serviceSessionReaders';
import { type SessionInfo, type SessionView } from './sessionProtocol';

const SESSION: SessionInfo = { name: 'bento_a_claude', alive: true, pid: 10, atShell: false, title: '✳ x', lastActivityEpochSec: 5 };
const VIEW: SessionView = { screen: '❯ ', claudeConfigDir: 'C:\\conta' };
const POWERSHELL = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';

function reader(children: ReadonlyArray<readonly [pid: number, parent: number, ...args: string[]]>, session: Partial<SessionInfo> = {}, view: () => Promise<SessionView | null> = async () => VIEW): ServiceClaudeSessionReader {
  const processes = new Map<number, RunningProcess>();
  for (const [pid, parent, ...args] of [[10, 1, 'C:\\claude.exe'] as const, ...children]) {
    processes.set(pid, { pid, args, parent: async () => processes.get(parent) ?? null, executable: async () => null });
  }
  return new ServiceClaudeSessionReader({ list: async () => [{ ...SESSION, ...session }], view }, { list: async () => [...processes.values()] });
}

describe('Claude da aba no serviço de sessões', () => {
  it('diz a conta e a tela; sem Claude na frente, ou num serviço de versão anterior, não há o que reabrir', async () => {
    expect(await reader([]).read('bento_a')).toEqual({ paneTitle: '✳ x', lastActivityEpochSec: 5, screen: '❯ ', configDir: 'C:\\conta' });
    expect(await reader([], { atShell: true }).read('bento_a')).toBeNull();
    expect(await reader([], { alive: false }).read('bento_a')).toBeNull();
    expect(await reader([], {}, () => Promise.reject(new Error('Pedido desconhecido.'))).read('bento_a')).toBeNull();
  });

  it('comando rodando é o shell que o Claude abriu, em qualquer nível; servidor MCP e o PowerShell à espera não são', async () => {
    const waiting = [11, 10, POWERSHELL, '-NoProfile', '-NoExit', '-Command', 'Import-Module x'] as const;
    const server = [12, 10, 'C:\\Windows\\System32\\cmd.exe', '/c', 'npx', 'mcp'] as const;
    const elsewhere = [13, 1, 'bash.exe', '-c', 'x'] as const;
    expect(await reader([waiting, server, elsewhere]).isRunningCommand('bento_a')).toBe(false);
    expect(await reader([waiting, server, [14, 12, 'C:\\Git\\bin\\bash.exe', '-c', 'npm test']]).isRunningCommand('bento_a')).toBe(true);
    expect(await reader([[15, 10, POWERSHELL, '-NoProfile', '-Command', 'npm test']]).isRunningCommand('bento_a')).toBe(true);
    expect(await reader([], { pid: 99 }).isRunningCommand('bento_a')).toBe(true);
  });
});
