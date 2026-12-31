import fs from 'node:fs/promises';
import path from 'node:path';
import { type ProcessMark } from '@bento/core-domain';

const PAGE_BYTES = 4096;

export interface ProcStat {
  readonly pid: number;
  readonly ppid: number;
  readonly startTime: number;
  readonly name: string;
  readonly rssBytes: number;
  readonly state: string;
}

export type ProcEnv = Pick<ProcessMark, 'tmux' | 'tabSession'> & { readonly port: number | null };

const NO_MARK: ProcEnv = { tmux: null, tabSession: null, port: null };

/** `/proc/<pid>/stat`: o nome vem entre parênteses e pode ter espaço e parêntese. */
export function parseStat(pid: number, text: string): ProcStat | null {
  const open = text.indexOf('(');
  const close = text.lastIndexOf(')');
  if (open < 0 || close < open) {
    return null;
  }
  const fields = text.slice(close + 2).split(' ');
  return {
    pid,
    ppid: Number(fields[1]),
    startTime: Number(fields[19]),
    name: text.slice(open + 1, close),
    state: fields[0] ?? '',
    rssBytes: Number(fields[21]) * PAGE_BYTES
  };
}

/** O `TMUX` dos processos traz o caminho resolvido: compara-se com o mesmo. */
export async function resolveSocketPath(socketPath: string): Promise<string> {
  const directory = path.dirname(socketPath);
  return path.join(await fs.realpath(directory).catch(() => directory), path.basename(socketPath));
}

export async function readStat(pid: number): Promise<ProcStat | null> {
  const text = await fs.readFile(`/proc/${pid}/stat`, 'utf8').catch(() => '');
  return parseStat(pid, text);
}

export async function readProcStats(): Promise<ProcStat[]> {
  const pids = (await fs.readdir('/proc')).filter((name) => /^\d+$/.test(name)).map(Number);
  const stats = await Promise.all(pids.map(readStat));
  return stats.filter((stat): stat is ProcStat => stat !== null);
}

/** Do ambiente de um processo só saem estas chaves; o resto nem é guardado (R18). */
export function parseEnviron(environ: string): ProcEnv {
  const values = new Map<string, string>();
  for (const entry of environ.split('\0')) {
    const match = /^(TMUX|TMUX_PANE|BENTO_TAB_SESSION|PORT)=(.*)$/.exec(entry);
    if (match) {
      values.set(match[1] ?? '', match[2] ?? '');
    }
  }
  const [socket, serverPid] = (values.get('TMUX') ?? '').split(',');
  const tmux = socket ? { socket, serverPid: Number(serverPid), pane: values.get('TMUX_PANE') ?? '' } : null;
  return { tmux, tabSession: values.get('BENTO_TAB_SESSION') ?? null, port: envPortOf(values.get('PORT')) };
}

function envPortOf(value: string | undefined): number | null {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 ? port : null;
}

/** O ambiente não muda depois que o processo nasce: lido uma vez por `pid` + instante de início. */
export class ProcEnviron {
  private cache = new Map<string, Promise<ProcEnv>>();

  public of({ pid, startTime }: Pick<ProcStat, 'pid' | 'startTime'>): Promise<ProcEnv> {
    const key = `${pid}:${startTime}`;
    const known = this.cache.get(key);
    if (known) {
      return known;
    }
    // Processo de outro usuário (ou que já saiu) não deixa ler: fica sem marca.
    const read = fs.readFile(`/proc/${pid}/environ`, 'utf8').then(parseEnviron, () => NO_MARK);
    this.cache.set(key, read);
    return read;
  }

  public retain(stats: ReadonlyArray<Pick<ProcStat, 'pid' | 'startTime'>>): void {
    const alive = new Set(stats.map((stat) => `${stat.pid}:${stat.startTime}`));
    this.cache = new Map([...this.cache].filter(([key]) => alive.has(key)));
  }

  /** Aba marcada em cada um destes processos, só dos que vieram do socket dado. */
  public async tabSessionsOf(pids: ReadonlyArray<number>, socket: string): Promise<Map<number, string>> {
    const stats = (await Promise.all(pids.map(readStat))).filter((stat): stat is ProcStat => stat !== null);
    const found = new Map<number, string>();
    await Promise.all(
      stats.map(async (stat) => {
        const { tmux, tabSession } = await this.of(stat);
        if (tabSession && tmux?.socket === socket) {
          found.set(stat.pid, tabSession);
        }
      })
    );
    this.retain(stats);
    return found;
  }
}

export interface ProcSockets {
  /** inode → porta em que escuta. */
  readonly listening: Map<number, number>;
  /** inode → porta desta máquina a que está conectado. */
  readonly connected: Map<number, number>;
}

/** 127.0.0.1, ::1 e ::ffff:127.0.0.1, como aparecem em `/proc/net/tcp*`. */
const LOOPBACK = new Set(['0100007F', '00000000000000000000000001000000', '0000000000000000FFFF00000100007F']);

/** Conteúdo de `/proc/net/tcp` e `tcp6` (estado 0A escuta, 01 conectado). */
export function parseSockets(table: string): ProcSockets {
  const sockets: ProcSockets = { listening: new Map(), connected: new Map() };
  for (const line of table.split('\n')) {
    const fields = line.trim().split(/\s+/);
    const [local, remote, state] = [fields[1], fields[2], fields[3]];
    const inode = Number(fields[9]);
    if (state === '0A') {
      sockets.listening.set(inode, portOf(local));
    } else if (state === '01' && LOOPBACK.has(remote?.split(':')[0] ?? '')) {
      sockets.connected.set(inode, portOf(remote));
    }
  }
  return sockets;
}

function portOf(address: string | undefined): number {
  return Number.parseInt(address?.split(':')[1] ?? '', 16);
}

export async function readSockets(): Promise<ProcSockets> {
  const tables = await Promise.all(['/proc/net/tcp', '/proc/net/tcp6'].map((file) => fs.readFile(file, 'utf8').catch(() => '')));
  return parseSockets(tables.join('\n'));
}

/** Inodes dos sockets abertos pelo processo. */
export async function socketInodesOf(pid: number): Promise<number[]> {
  const fds = await fs.readdir(`/proc/${pid}/fd`).catch(() => []);
  const links = await Promise.all(fds.map((fd) => fs.readlink(`/proc/${pid}/fd/${fd}`).catch(() => '')));
  return links.flatMap((link) => {
    const match = /^socket:\[(\d+)\]$/.exec(link);
    return match ? [Number(match[1])] : [];
  });
}
