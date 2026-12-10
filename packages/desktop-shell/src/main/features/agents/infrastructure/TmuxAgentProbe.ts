import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { type AgentProbe, type AgentSessionProbe } from '@bento/core-domain';
import { CLAUDE_SESSION_SUFFIX } from '../../task-tabs';

const execFileAsync = promisify(execFile);
const PANE_FORMAT = '#{session_name}\t#{pane_pid}\t#{session_activity}\t#{pane_title}';

export interface PaneRow {
  readonly session: string;
  readonly pid: number;
  readonly activity: number;
  readonly title: string;
}

export function parsePaneRows(output: string): PaneRow[] {
  return output.split('\n').flatMap((line) => {
    const [session, pid, activity, ...title] = line.split('\t');
    if (!session || !pid || !activity) {
      return [];
    }
    return [{ session, pid: Number(pid), activity: Number(activity), title: title.join('\t') }];
  });
}

/** Pids que têm um filho chamado `claude` (saída de `ps -eo pid=,ppid=,comm=`). */
export function parentsOfClaude(psOutput: string): Set<number> {
  const parents = new Set<number>();
  for (const line of psOutput.split('\n')) {
    const [, ppid, comm] = line.trim().split(/\s+/);
    if (comm === 'claude' && ppid) {
      parents.add(Number(ppid));
    }
  }
  return parents;
}

/**
 * Sonda as sessões `<aba>_claude` só com metadados do tmux (título do pane, atividade) e a árvore
 * de processos. Não lê a saída do terminal.
 */
export class TmuxAgentProbe implements AgentSessionProbe {
  public constructor(
    private readonly socketPath: string,
    private readonly tmuxBinary: string = '/usr/bin/tmux'
  ) {}

  public async probeAll(names: ReadonlyArray<string>): Promise<ReadonlyMap<string, AgentProbe>> {
    const [panes, claudeParents] = await Promise.all([this.listPanes(), this.listClaudeParents()]);
    const bySession = new Map(panes.map((row) => [row.session, row]));
    const result = new Map<string, AgentProbe>();
    for (const name of names) {
      const row = bySession.get(`${name}${CLAUDE_SESSION_SUFFIX}`);
      if (row) {
        result.set(name, {
          sessionExists: true,
          claudeRunning: claudeParents.has(row.pid),
          paneTitle: row.title,
          lastActivityEpochSec: row.activity
        });
      }
    }
    return result;
  }

  private async listPanes(): Promise<PaneRow[]> {
    try {
      const { stdout } = await execFileAsync(this.tmuxBinary, [
        '-S',
        this.socketPath,
        'list-panes',
        '-a',
        '-F',
        PANE_FORMAT
      ]);
      return parsePaneRows(stdout);
    } catch {
      return [];
    }
  }

  private async listClaudeParents(): Promise<Set<number>> {
    try {
      const { stdout } = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=,comm=']);
      return parentsOfClaude(stdout);
    } catch {
      return new Set();
    }
  }
}
