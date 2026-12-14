import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  type EnsureTerminalSessionRequest,
  type TerminalSessionGateway
} from '@bento/core-domain';
import { descendantsOf, terminateProcesses } from './processTree';

const execFileAsync = promisify(execFile);

export function resolveDefaultTmuxSocketPath(): string {
  const overrideSocket = process.env['BENTO_TMUX_SOCKET']?.trim();
  if (overrideSocket && overrideSocket.length > 0) {
    return overrideSocket;
  }
  const runtimeDir = process.env['XDG_RUNTIME_DIR']?.trim();
  const baseDir =
    runtimeDir && runtimeDir.length > 0
      ? path.join(runtimeDir, 'bento-tmux')
      : path.join(os.tmpdir(), `bento-tmux-${process.getuid?.() ?? 'user'}`);
  return path.join(baseDir, 'bento.sock');
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Argumentos do `tmux new-session`. O comando vai como argv (`sh -c <script>`), sem passar pelo
 * `default-shell` do tmux: com fish como shell padrão, `unset` e `${VAR:-x}` quebram e a sessão morre.
 */
export function buildNewSessionArgs(
  socketPath: string,
  request: EnsureTerminalSessionRequest
): string[] {
  const args = ['-S', socketPath, 'new-session', '-d', '-s', request.sessionName, '-c', request.workingDirectory];
  for (const [key, value] of Object.entries(request.environment ?? {})) {
    args.push('-e', `${key}=${value}`);
  }
  if (request.command) {
    const unsets = (request.unsetEnvironment ?? []).map((key) => `unset ${key}`);
    args.push('sh', '-c', [...unsets, request.command].join('; '));
  }
  return args;
}

export { shellQuote };

export class TmuxCliSessionAdapter implements TerminalSessionGateway {
  public constructor(
    private readonly socketPath: string = resolveDefaultTmuxSocketPath(),
    private readonly tmuxBinary: string = '/usr/bin/tmux'
  ) {}

  public getSocketPath(): string {
    return this.socketPath;
  }

  public async hasSession(sessionName: string): Promise<boolean> {
    try {
      await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'has-session', '-t', sessionName]);
      return true;
    } catch {
      return false;
    }
  }

  public async ensureSession(request: EnsureTerminalSessionRequest): Promise<void> {
    if (await this.hasSession(request.sessionName)) {
      return;
    }

    await fs.mkdir(path.dirname(this.socketPath), { recursive: true, mode: 0o700 });

    await execFileAsync(this.tmuxBinary, buildNewSessionArgs(this.socketPath, request), {
      env: {
        ...process.env,
        BENTO_TAB_INDEX: String(request.tabIndex),
        BENTO_PORT_OFFSET: String(request.portOffset)
      }
    });
  }

  public async killSession(sessionName: string): Promise<void> {
    if (!(await this.hasSession(sessionName))) {
      return;
    }

    // kill-session só manda SIGHUP: MCPs e filhos que o ignoram ficariam vivos sem a aba.
    const tree = await this.processTreeOf(sessionName);
    await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'kill-session', '-t', sessionName]);
    await terminateProcesses(tree);
  }

  /** Quando a sessão foi criada (ms); null se ela não existe. */
  public async sessionCreatedAtMs(sessionName: string): Promise<number | null> {
    try {
      const { stdout } = await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'display-message', '-p', '-t', sessionName, '#{session_created}']);
      const seconds = Number(stdout.trim());
      return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
    } catch {
      return null;
    }
  }

  /** Nomes de todas as sessões do socket do Bento; sem servidor tmux, lista vazia. */
  public async listSessions(): Promise<string[]> {
    try {
      const { stdout } = await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'list-sessions', '-F', '#{session_name}']);
      return stdout.split('\n').filter((name) => name.length > 0);
    } catch {
      return [];
    }
  }

  /** Pids dos panes da sessão e de todos os descendentes deles. */
  private async processTreeOf(sessionName: string): Promise<number[]> {
    try {
      const panes = await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'list-panes', '-s', '-t', sessionName, '-F', '#{pane_pid}']);
      const roots = panes.stdout.split('\n').map(Number).filter((pid) => pid > 0);
      const ps = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=']);
      return descendantsOf(ps.stdout, roots);
    } catch {
      return [];
    }
  }
}
