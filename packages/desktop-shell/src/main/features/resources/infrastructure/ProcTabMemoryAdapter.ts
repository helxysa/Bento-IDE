import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { type TabMemoryGateway, type TabProcesses } from '@bento/core-domain';

const execFileAsync = promisify(execFile);

export interface ProcessRow {
  readonly pid: number;
  readonly ppid: number;
  readonly rssBytes: number;
  readonly comm: string;
}

/** Saída de `ps -eo pid=,ppid=,rss=,comm=` (rss em KiB). */
export function parseProcessRows(output: string): ProcessRow[] {
  return output.split('\n').flatMap((line) => {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    return match ? [{ pid: Number(match[1]), ppid: Number(match[2]), rssBytes: Number(match[3]) * 1024, comm: (match[4] ?? '').trim() }] : [];
  });
}

/** Soma a RAM das árvores de processos a partir das raízes (cada processo conta uma vez). */
export function sumTreeRss(rows: ReadonlyArray<ProcessRow>, roots: ReadonlyArray<number>): number {
  const children = new Map<number, number[]>();
  rows.forEach((row) => children.set(row.ppid, [...(children.get(row.ppid) ?? []), row.pid]));
  const rss = new Map(rows.map((row) => [row.pid, row.rssBytes]));
  const seen = new Set<number>();
  const pending = roots.filter((pid) => rss.has(pid));
  while (pending.length > 0) {
    const pid = pending.pop() ?? 0;
    if (!seen.has(pid)) {
      seen.add(pid);
      pending.push(...(children.get(pid) ?? []));
    }
  }
  return [...seen].reduce((total, pid) => total + (rss.get(pid) ?? 0), 0);
}

/** Saída de `tmux list-panes -a -F '#{session_name}\t#{pane_pid}'`. */
export function parsePanePids(output: string): Map<string, number[]> {
  const bySession = new Map<string, number[]>();
  for (const line of output.split('\n')) {
    const [session, pid] = line.split('\t');
    if (session && pid && /^\d+$/.test(pid)) {
      bySession.set(session, [...(bySession.get(session) ?? []), Number(pid)]);
    }
  }
  return bySession;
}

/**
 * RAM dos processos de cada aba: as sessões tmux dela (terminal e Claude, com tudo que rodam) e o
 * navegador headless dela (perfil `<perfis>/<aba>`). O Theia é um só para todas as abas e não entra.
 */
export class ProcTabMemoryAdapter implements TabMemoryGateway {
  public constructor(
    private readonly tmuxSocketPath: string,
    private readonly browserProfileRoot: string,
    private readonly tmuxBinary: string = '/usr/bin/tmux'
  ) {}

  public async memoryOfTabs(tabs: ReadonlyArray<TabProcesses>): Promise<ReadonlyMap<string, number>> {
    const [rows, panes] = await Promise.all([this.listProcesses(), this.listPanes()]);
    const browsers = await this.browserRoots(rows);
    return new Map(
      tabs.map((tab) => {
        const roots = [...tab.sessionNames.flatMap((name) => panes.get(name) ?? []), ...(browsers.get(this.profileOf(tab.tabId)) ?? [])];
        return [tab.tabId, sumTreeRss(rows, roots)];
      })
    );
  }

  private profileOf(tabId: string): string {
    return path.join(this.browserProfileRoot, tabId.replace(/[^A-Za-z0-9_-]/g, '_'));
  }

  /** Processo principal de cada Chromium headless do Bento, pelo `--user-data-dir`. */
  private async browserRoots(rows: ReadonlyArray<ProcessRow>): Promise<Map<string, number[]>> {
    const found = new Map<string, number[]>();
    const candidates = rows.filter((row) => /chrom/i.test(row.comm));
    const candidatePids = new Set(candidates.map((row) => row.pid));
    for (const row of candidates.filter((item) => !candidatePids.has(item.ppid))) {
      const args = (await fs.readFile(`/proc/${row.pid}/cmdline`, 'utf8').catch(() => '')).split('\0');
      const profile = args.find((arg) => arg.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
      if (profile && path.dirname(profile) === this.browserProfileRoot) {
        found.set(profile, [...(found.get(profile) ?? []), row.pid]);
      }
    }
    return found;
  }

  private async listProcesses(): Promise<ProcessRow[]> {
    const { stdout } = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=,rss=,comm='], { maxBuffer: 8 * 1024 * 1024 }).catch(() => ({ stdout: '' }));
    return parseProcessRows(stdout);
  }

  private async listPanes(): Promise<Map<string, number[]>> {
    const format = '#{session_name}\t#{pane_pid}';
    const { stdout } = await execFileAsync(this.tmuxBinary, ['-S', this.tmuxSocketPath, 'list-panes', '-a', '-F', format]).catch(() => ({
      stdout: ''
    }));
    return parsePanePids(stdout);
  }
}
