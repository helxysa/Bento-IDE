import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import { findTabProcesses, type LiveTmux, type ProcessSnapshot, type TabProcessFindings, type TmuxPane } from '@bento/core-domain';
import { ProcEnviron, type ProcSockets, type ProcStat, readProcStats, readSockets, resolveSocketPath, socketInodesOf } from './procReader';

const execFileAsync = promisify(execFile);
/** Sem servidor do tmux não há pane; qualquer outra falha é "não deu para conferir". */
const NO_SERVER = /no server running|error connecting to .*\(No such file or directory\)/;

export interface TabProcessScan extends TabProcessFindings {
  readonly ok: boolean;
}

/**
 * O que cada aba deixou rodando, lido de `/proc`. A linha de comando só é olhada para reconhecer o
 * Bash do Claude e o navegador do Bento: não sai daqui nem vai para o log (R18).
 */
export class ProcTabProcessScanner {
  private readonly environ = new ProcEnviron();

  public constructor(
    private readonly tmuxSocketPath: string,
    private readonly browserProfileRoot: string,
    private readonly tmuxBinary: string = '/usr/bin/tmux',
    private readonly selfPid: number = process.pid
  ) {}

  public async scan(openTabSessions: ReadonlyArray<string>): Promise<TabProcessScan> {
    try {
      const [stats, live, sockets] = await Promise.all([readProcStats(), this.liveTmux(), readSockets()]);
      const rows = await Promise.all(stats.map((stat) => this.snapshotOf(stat, live.socket, sockets)));
      this.environ.retain(stats);
      return { ok: true, ...findTabProcesses(rows, { live, openTabs: new Set(openTabSessions), selfPid: this.selfPid }) };
    } catch {
      return { ok: false, byTab: new Map(), closed: [], unidentified: [] };
    }
  }

  /** Detalhes (comando, pasta, portas) só dos processos vindos do tmux deste Bento. */
  private async snapshotOf(stat: ProcStat, socket: string, sockets: ProcSockets): Promise<ProcessSnapshot> {
    const env = await this.environ.of(stat);
    const bare = {
      ...stat,
      tmux: env.tmux,
      tabSession: env.tabSession,
      envPort: env.port,
      cwd: '',
      executable: '',
      argv: [],
      ports: [],
      connectedTo: [],
      bashToolShell: false,
      bentoBrowser: false
    };
    if (env.tmux?.socket !== socket) {
      return bare;
    }
    const [command, cwd, executable, inodes] = await Promise.all([
      fs.readFile(`/proc/${stat.pid}/cmdline`, 'utf8').catch(() => ''),
      fs.readlink(`/proc/${stat.pid}/cwd`).catch(() => ''),
      fs.readlink(`/proc/${stat.pid}/exe`).catch(() => ''),
      socketInodesOf(stat.pid)
    ]);
    const portsIn = (table: Map<number, number>) => inodes.flatMap((inode) => table.get(inode) ?? []);
    return {
      ...bare,
      cwd,
      executable,
      argv: command.replace(/\0+$/, '').split('\0'),
      ports: portsIn(sockets.listening),
      connectedTo: portsIn(sockets.connected),
      bashToolShell: command.includes('/shell-snapshots/'),
      bentoBrowser: command.includes(`--user-data-dir=${this.browserProfileRoot}/`)
    };
  }

  private async liveTmux(): Promise<LiveTmux> {
    const socket = await resolveSocketPath(this.tmuxSocketPath);
    // Pane morto não tem processo: o pid dele já pode ser de outro.
    const format = '#{pid}\t#{pane_id}\t#{session_name}\t#{?pane_dead,0,#{pane_pid}}';
    const stdout = await execFileAsync(this.tmuxBinary, ['-S', socket, 'list-panes', '-a', '-F', format], { windowsHide: true }).then(
      (result) => result.stdout,
      (error: { stderr?: string }) => {
        if (NO_SERVER.test(error.stderr ?? '')) {
          return '';
        }
        throw error;
      }
    );
    const lines = stdout.split('\n').filter(Boolean).map((line) => line.split('\t'));
    const panes: TmuxPane[] = lines.map(([, pane = '', session = '', pid]) => ({ pane, session, pid: Number(pid) }));
    return { socket, serverPid: lines.length > 0 ? Number(lines[0]?.[0]) : null, panes };
  }
}
