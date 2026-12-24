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
import { resolvePythonTerminalEnv } from './pythonTerminalEnv';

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
  const script = initialScript(request);
  if (script !== null) {
    args.push('sh', '-c', script);
  }
  if (request.keepOutputOnExit) {
    // Na mesma chamada do tmux: vale antes de o comando terminar. O formato vazio tira o "Pane is dead";
    // ele só existe no tmux 3.3+, e `-q` faz o 3.2 (Ubuntu 22.04) ignorar em vez de falhar a chamada inteira.
    const target = ['-t', request.sessionName];
    args.push(';', 'set-option', '-w', ...target, 'remain-on-exit', 'on', ';', 'set-option', '-q', '-w', ...target, 'remain-on-exit-format', ' ');
  }
  return args;
}

/**
 * Roteiro inicial da sessão. Com foto (`replayFile`, depois de reiniciar o computador): mostra a
 * tela guardada e então o comando; sem comando, abre o shell da pessoa como o tmux abriria (login);
 * terminal de comando (`keepOutputOnExit`) fica só com a tela.
 */
function initialScript(request: EnsureTerminalSessionRequest): string | null {
  const replay = request.replayFile ? `cat ${shellQuote(request.replayFile)} 2>/dev/null` : null;
  const main = request.command ?? (replay && !request.keepOutputOnExit ? 'exec "${SHELL:-/bin/sh}" -l' : null);
  // Terminal que fica só com a saída: processo que termina na hora (cat, echo) perde o fim no tmux 3.2,
  // que fecha o painel antes de ler tudo (2 em 30 sem a pausa, 0 com ela, no Ubuntu 22.04).
  const settle = request.keepOutputOnExit ? 'sleep 0.5' : null;
  const steps = [replay, main, settle].filter((step): step is string => step !== null);
  if (steps.length === 0) {
    return null;
  }
  const unsets = (request.unsetEnvironment ?? []).map((key) => `unset ${key}`);
  return [...unsets, ...steps].join('; ');
}

export { shellQuote };

export class TmuxCliSessionAdapter implements TerminalSessionGateway {
  public constructor(
    private readonly socketPath: string = resolveDefaultTmuxSocketPath(),
    private readonly tmuxBinary: string = '/usr/bin/tmux',
    /** Ambiente do projeto na pasta da sessão (virtualenv Python, R52); o da chamada vence. */
    private readonly projectEnvironment: (directory: string) => Promise<Record<string, string>> = resolvePythonTerminalEnv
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

    const environment = { ...(await this.projectEnvironment(request.workingDirectory)), ...request.environment };
    // Por `-e`: o ambiente do processo `tmux` só vale para quem sobe o servidor, e as abas seguintes
    // herdariam o índice e o offset da primeira.
    const tabEnvironment = { BENTO_TAB_INDEX: String(request.tabIndex), BENTO_PORT_OFFSET: String(request.portOffset) };
    await execFileAsync(this.tmuxBinary, buildNewSessionArgs(this.socketPath, { ...request, environment: { ...environment, ...tabEnvironment } }));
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
      const panes = await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, 'list-panes', '-s', '-t', sessionName, '-F', '#{pane_dead} #{pane_pid}']);
      // Pane morto (saída guardada na tela): o pid dele já pode ser de outro processo.
      const roots = panes.stdout
        .split('\n')
        .filter((line) => line.startsWith('0 '))
        .map((line) => Number(line.slice(2)))
        .filter((pid) => pid > 0);
      const ps = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=']);
      return descendantsOf(ps.stdout, roots);
    } catch {
      return [];
    }
  }
}
