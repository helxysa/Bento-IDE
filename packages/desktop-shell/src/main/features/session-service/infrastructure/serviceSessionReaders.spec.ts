import { afterEach, describe, expect, it, vi } from 'vitest';
import { type RunningProcess } from '../../../shared/runningProcesses';
import { ServiceClaudeSessionReader } from './serviceSessionReaders';
import { type SessionInfo, type SessionView } from './sessionProtocol';

const SESSION: SessionInfo = { name: 'bento_a_claude', alive: true, pid: 10, atShell: false, title: '✳ x', lastActivityEpochSec: 5 };
const VIEW: SessionView = { screen: '❯ ', claudeConfigDir: 'C:\\conta' };
const POWERSHELL = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';

const CLAUDE = [10, 1, 'C:\\claude.exe'] as const;

function reader(children: ReadonlyArray<readonly [pid: number, parent: number, ...args: string[]]>, session: Partial<SessionInfo> = {}, view: () => Promise<SessionView | null> = async () => VIEW): ServiceClaudeSessionReader {
  const processes = new Map<number, RunningProcess>();
  for (const [pid, parent, ...args] of [CLAUDE, ...children]) {
    processes.set(pid, { pid, args, parent: async () => processes.get(parent) ?? null, executable: async () => null });
  }
  const list = async (): Promise<RunningProcess[]> => [...processes.values()];
  return new ServiceClaudeSessionReader({ list: async () => [{ ...SESSION, ...session }], view }, { list }, { list });
}

describe('Claude da aba no serviço de sessões', () => {
  afterEach(() => void vi.useRealTimers());

  it('diz a conta e a tela; sem Claude na frente, ou num serviço de versão anterior, não há o que reabrir', async () => {
    expect(await reader([]).read('bento_a')).toEqual({ paneTitle: '✳ x', lastActivityEpochSec: 5, screen: '❯ ', configDir: 'C:\\conta', projectBrowser: false, denialPassed: false });
    expect(await reader([], { atShell: true }).read('bento_a')).toBeNull();
    expect(await reader([], { alive: false }).read('bento_a')).toBeNull();
    expect(await reader([], {}, () => Promise.reject(new Error('Pedido desconhecido.'))).read('bento_a')).toBeNull();
  });

  it('percebe o Playwright do projeto embaixo do Claude; o do Bento e o de um comando dele não contam', async () => {
    const seen = async (...children: Parameters<typeof reader>[0]) => (await reader(children).read('bento_a'))?.projectBrowser;
    const cli = 'C:\\p\\node_modules\\@playwright\\mcp\\cli.js';
    expect(await seen([11, 10, 'C:\\Windows\\System32\\cmd.exe', '/c', 'npx', 'x'], [12, 11, 'node.exe', cli])).toBe(true);
    expect(await seen([11, 10, 'node.exe', cli, '--cdp-endpoint', 'http://127.0.0.1:1'])).toBe(false);
    expect(await seen([11, 10, 'C:\\Git\\bin\\bash.exe', '-c', 'npx @playwright/mcp'], [12, 11, 'node.exe', cli])).toBe(false);
    const denied = [10, 1, 'C:\\claude.exe', '--settings', '{"deniedMcpServers":[{"serverName":"playwright"}]}'] as const;
    expect((await reader([denied]).read('bento_a'))?.denialPassed).toBe(true);
  });

  it('Windows que demora a listar os programas não segura o painel: responde sem o aviso', async () => {
    vi.useFakeTimers();
    const stuck = { list: () => new Promise<never>(() => undefined) };
    const read = new ServiceClaudeSessionReader({ list: async () => [SESSION], view: async () => VIEW }, stuck, stuck).read('bento_a');
    await vi.advanceTimersByTimeAsync(3000);
    expect(await Promise.race([read, 'ainda esperando'])).toMatchObject({ screen: '❯ ', projectBrowser: false, denialPassed: false });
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
