import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import { RELAUNCH_SESSION_PREFIX, type RelaunchRecipe, type RelaunchStatus, type ServerLauncherGateway, type TerminalSessionGateway } from '@bento/core-domain';
import { descendantsOf } from '../../../shared/processTree';
import { readProcStats, readSockets, socketInodesOf } from './procReader';

const execFileAsync = promisify(execFile);
const DOWN: RelaunchStatus = { alive: false, exitCode: null, ports: [] };

export interface TmuxServerLauncherDeps {
  readonly terminal: Pick<TerminalSessionGateway, 'ensureSession' | 'killSession'>;
  readonly socketPath: string;
  readonly tmuxBinary?: string;
  /** Índice e offset da aba dona, para o servidor nascer com o ambiente dela. */
  readonly ownerOf: (tabSession: string) => Promise<{ readonly tabIndex: number; readonly portOffset: number }>;
}

const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

/** O `sh` fica acima do servidor (o código de saída é o dele): o `sleep` dá tempo de o tmux ler o fim. */
function scriptOf({ argv, nodeDir, port }: RelaunchRecipe): string {
  const exports = [...(nodeDir ? [`export PATH=${quote(nodeDir)}:"$PATH"`] : []), ...(port ? [`export PORT=${port}`] : [])];
  return [...exports, argv.map(quote).join(' '), 'bento_code=$?', 'sleep 0.5', 'exit $bento_code'].join('; ');
}

/** Sobe cada servidor religado numa sessão própria (`bentosrv_<id>`), marcada com a aba dona. */
export class TmuxServerLauncher implements ServerLauncherGateway {
  public constructor(private readonly deps: TmuxServerLauncherDeps) {}

  public async launch(recipe: RelaunchRecipe): Promise<void> {
    await this.kill(recipe.id);
    const owner = await this.deps.ownerOf(recipe.tabSession);
    await this.deps.terminal.ensureSession({
      sessionName: `${RELAUNCH_SESSION_PREFIX}${recipe.id}`,
      tabSession: recipe.tabSession,
      workingDirectory: recipe.folder,
      tabIndex: owner.tabIndex,
      portOffset: owner.portOffset,
      command: scriptOf(recipe),
      keepOutputOnExit: true
    });
  }

  public kill(id: string): Promise<void> {
    return this.deps.terminal.killSession(`${RELAUNCH_SESSION_PREFIX}${id}`);
  }

  public async status(id: string): Promise<RelaunchStatus> {
    const format = '#{pane_dead} #{pane_dead_status} #{pane_pid}';
    const args = ['-S', this.deps.socketPath, 'list-panes', '-s', '-t', `=${RELAUNCH_SESSION_PREFIX}${id}`, '-F', format];
    const line = await execFileAsync(this.deps.tmuxBinary ?? '/usr/bin/tmux', args).then(
      (result) => result.stdout.split('\n')[0] ?? '',
      () => ''
    );
    const [dead, code, pid] = line.split(' ');
    if (dead === undefined || dead === '') {
      return DOWN;
    }
    if (dead === '1') {
      return { ...DOWN, exitCode: code ? Number(code) : null };
    }
    const table = (await readProcStats()).map((stat) => `${stat.pid} ${stat.ppid}`).join('\n');
    return { alive: true, exitCode: null, ports: await portsOf(descendantsOf(table, [Number(pid)])) };
  }

  public async busyPort(ports: ReadonlyArray<number>): Promise<string | null> {
    const { listening } = await readSockets();
    const taken = new Set([...listening].filter(([, port]) => ports.includes(port)).map(([inode]) => inode));
    if (taken.size === 0) {
      return null;
    }
    for (const { pid, name } of await readProcStats()) {
      if ((await socketInodesOf(pid)).some((inode) => taken.has(inode))) {
        // O Node chama a própria thread de `MainThread`: o que diz algo é o executável.
        const executable = await fs.readlink(`/proc/${pid}/exe`).catch(() => '');
        return executable.slice(executable.lastIndexOf('/') + 1) || name;
      }
    }
    return 'outro programa';
  }
}

async function portsOf(pids: ReadonlyArray<number>): Promise<number[]> {
  const [{ listening }, inodes] = await Promise.all([readSockets(), Promise.all(pids.map(socketInodesOf))]);
  return [...new Set(inodes.flat().flatMap((inode) => listening.get(inode) ?? []))].sort((a, b) => a - b);
}
