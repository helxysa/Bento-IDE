import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { claudeSessionName, isCommandSessionOf, type TabMemory, type TabMemoryGateway, type TabProcesses } from '@bento/core-domain';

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

/**
 * Soma a RAM das árvores de processos a partir das raízes (cada processo conta uma vez). Com `seen`
 * de fora, várias somas seguidas não contam o mesmo processo duas vezes.
 */
export function sumTreeRss(rows: ReadonlyArray<ProcessRow>, roots: ReadonlyArray<number>, seenAcross?: Set<number>): number {
  const { children, rss } = processIndex(rows);
  const seen = seenAcross ?? new Set<number>();
  const counted: number[] = [];
  const pending = roots.filter((pid) => rss.has(pid));
  while (pending.length > 0) {
    const pid = pending.pop() ?? 0;
    if (!seen.has(pid)) {
      seen.add(pid);
      counted.push(pid);
      pending.push(...(children.get(pid) ?? []));
    }
  }
  return counted.reduce((total, pid) => total + (rss.get(pid) ?? 0), 0);
}

interface ProcessIndex {
  readonly children: ReadonlyMap<number, number[]>;
  readonly rss: ReadonlyMap<number, number>;
}

/** Índice da tabela montado uma vez por leitura: as várias somas por aba reusam (R70: < 50 ms com 20 abas). */
const indexes = new WeakMap<ReadonlyArray<ProcessRow>, ProcessIndex>();

function processIndex(rows: ReadonlyArray<ProcessRow>): ProcessIndex {
  const cached = indexes.get(rows);
  if (cached) {
    return cached;
  }
  const children = new Map<number, number[]>();
  for (const row of rows) {
    const siblings = children.get(row.ppid);
    if (siblings) {
      siblings.push(row.pid);
    } else {
      children.set(row.ppid, [row.pid]);
    }
  }
  const index = { children, rss: new Map(rows.map((row) => [row.pid, row.rssBytes])) };
  indexes.set(rows, index);
  return index;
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

  public async memoryOfTabs(tabs: ReadonlyArray<TabProcesses>): Promise<ReadonlyMap<string, TabMemory>> {
    const [rows, panes] = await Promise.all([this.listProcesses(), this.listPanes()]);
    const browsers = await this.browserRoots(rows);
    return new Map(tabs.map((tab) => [tab.tabId, this.partsOf(tab, rows, { panes, browsers })]));
  }

  /** Navegador primeiro (pode ser filho do MCP do Claude): cada processo entra numa parte só. */
  private partsOf(
    tab: TabProcesses,
    rows: ReadonlyArray<ProcessRow>,
    found: { readonly panes: ReadonlyMap<string, number[]>; readonly browsers: ReadonlyMap<string, number[]> }
  ): TabMemory {
    const seen = new Set<number>();
    const commandSessions = [...found.panes.keys()].filter((name) => isCommandSessionOf(tab.tabSessionName, name));
    const browser = sumTreeRss(rows, found.browsers.get(this.profileOf(tab.tabId)) ?? [], seen);
    const claude = sumTreeRss(rows, found.panes.get(claudeSessionName(tab.tabSessionName)) ?? [], seen);
    const commandTerminals = sumTreeRss(rows, commandSessions.flatMap((name) => found.panes.get(name) ?? []), seen);
    const terminal = sumTreeRss(rows, found.panes.get(tab.tabSessionName) ?? [], seen);
    return { claude, browser, commandTerminals, commandTerminalCount: commandSessions.length, terminal, total: claude + browser + commandTerminals + terminal };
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
    // Pane morto (saída de comando guardada na tela) não tem processo: o pid dele já pode ser de outro.
    const format = '#{session_name}\t#{?pane_dead,0,#{pane_pid}}';
    const { stdout } = await execFileAsync(this.tmuxBinary, ['-S', this.tmuxSocketPath, 'list-panes', '-a', '-F', format]).catch(() => ({
      stdout: ''
    }));
    return parsePanePids(stdout);
  }
}
