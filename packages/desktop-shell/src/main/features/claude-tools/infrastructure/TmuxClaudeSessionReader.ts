import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { claudeSessionName, type ClaudeSessionReader, type OpenClaudeSession } from '@bento/core-domain';

const execFileAsync = promisify(execFile);
// `window_activity` acompanha a saída; `session_activity` fica parado numa sessão sem cliente digitando.
/** Todo comando que o Claude roda (também em segundo plano) carrega o snapshot do shell dele. */
const CLAUDE_COMMAND_MARK = 'shell-snapshots';

interface Process {
  readonly pid: number;
  readonly ppid: number;
  readonly args: string;
}

export function parseProcesses(output: string): Process[] {
  return output.split('\n').flatMap((line) => {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    return match ? [{ pid: Number(match[1]), ppid: Number(match[2]), args: match[3] ?? '' }] : [];
  });
}

/** O `claude` filho do painel e se há comando dele rodando; null = não há Claude. */
export function claudeUnder(processes: ReadonlyArray<Process>, panePid: number): { readonly busy: boolean } | null {
  const claude = processes.find((item) => item.ppid === panePid && /(^|\/)claude(\s|$)/.test(item.args));
  if (!claude) {
    return null;
  }
  const pending = [claude.pid];
  for (let pid = pending.pop(); pid !== undefined; pid = pending.pop()) {
    for (const child of processes.filter((item) => item.ppid === pid)) {
      if (child.args.includes(CLAUDE_COMMAND_MARK)) {
        return { busy: true };
      }
      pending.push(child.pid);
    }
  }
  return { busy: false };
}

/**
 * Situação do Claude aberto numa aba. A tela é lida só para saber se o campo de digitação está
 * vazio: fica em memória, nunca vai para log nem IPC (R18).
 */
export class TmuxClaudeSessionReader implements ClaudeSessionReader {
  public constructor(
    private readonly socketPath: string,
    private readonly tmuxBinary: string = '/usr/bin/tmux'
  ) {}

  public async read(tmuxSessionName: string): Promise<OpenClaudeSession | null> {
    const session = claudeSessionName(tmuxSessionName);
    const pane = await this.pane(session, '#{pane_pid}\t#{window_activity}\t#{pane_title}');
    const [pid, activity, ...title] = (pane ?? '').trimEnd().split('\t');
    if (!pid || !(await this.claudeOf(pid))) {
      return null;
    }
    const environment = await this.tmux(['show-environment', '-t', `=${session}:`, 'CLAUDE_CONFIG_DIR']);
    return {
      paneTitle: title.join('\t'),
      lastActivityEpochSec: Number(activity ?? 0),
      screen: (await this.tmux(['capture-pane', '-p', '-e', '-t', `=${session}:`])) ?? '',
      configDir: /^CLAUDE_CONFIG_DIR=(.+)$/m.exec(environment ?? '')?.[1] ?? null
    };
  }

  public async isRunningCommand(tmuxSessionName: string): Promise<boolean> {
    const pid = await this.pane(claudeSessionName(tmuxSessionName), '#{pane_pid}');
    // Não deu para olhar: na dúvida, está ocupado.
    return (pid ? await this.claudeOf(pid) : null)?.busy ?? true;
  }

  /** `display-message` numa sessão que não existe derruba o tmux 3.2 (Ubuntu 22.04), com todos os terminais. */
  private pane(session: string, format: string): Promise<string | null> {
    return this.tmux(['list-panes', '-t', `=${session}:`, '-F', format]);
  }

  private async claudeOf(panePid: string): Promise<ReturnType<typeof claudeUnder>> {
    const ps = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=,args='], { maxBuffer: 16 * 1024 * 1024, windowsHide: true });
    return claudeUnder(parseProcesses(ps.stdout), Number(panePid));
  }

  /** Sessão ou variável que não existe devolve null. */
  private async tmux(args: ReadonlyArray<string>): Promise<string | null> {
    try {
      return (await execFileAsync(this.tmuxBinary, ['-S', this.socketPath, ...args])).stdout;
    } catch {
      return null;
    }
  }
}
