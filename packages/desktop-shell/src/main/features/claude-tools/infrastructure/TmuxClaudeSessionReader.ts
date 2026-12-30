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

/** Playwright que não é o nosso: o bento-browser sai como `bento-browser-mcp.cjs`. */
const PROJECT_BROWSER_MARK = /@playwright\/mcp|playwright-mcp(\s|"|$)/;

/** O `claude` filho do painel, se há comando dele rodando e se subiu o Playwright do projeto; null = não há Claude. */
export function claudeUnder(processes: ReadonlyArray<Process>, panePid: number): { readonly busy: boolean; readonly projectBrowser: boolean; readonly denialPassed: boolean } | null {
  const claude = processes.find((item) => item.ppid === panePid && /(^|\/)claude(\s|$)/.test(item.args));
  if (!claude) {
    return null;
  }
  const pending = [claude.pid];
  let busy = false;
  let projectBrowser = false;
  for (let pid = pending.pop(); pid !== undefined; pid = pending.pop()) {
    for (const child of processes.filter((item) => item.ppid === pid)) {
      // Os comandos do Claude não são servidores MCP dele: não descem.
      if (child.args.includes(CLAUDE_COMMAND_MARK)) {
        busy = true;
        continue;
      }
      // O nosso, fora do AppImage, também é `@playwright/mcp`, mas sempre com `--cdp-endpoint`.
      projectBrowser ||= PROJECT_BROWSER_MARK.test(child.args) && !child.args.includes('--cdp-endpoint');
      pending.push(child.pid);
    }
  }
  return { busy, projectBrowser, denialPassed: claude.args.includes('deniedMcpServers') };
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
    const pane = await this.tmux(['display-message', '-p', '-t', `=${session}:`, '#{pane_pid}\t#{window_activity}\t#{pane_title}']);
    const [pid, activity, ...title] = (pane ?? '').trimEnd().split('\t');
    if (!pid) {
      return null;
    }
    const ps = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=,args='], { maxBuffer: 16 * 1024 * 1024 });
    const claude = claudeUnder(parseProcesses(ps.stdout), Number(pid));
    if (!claude) {
      return null;
    }
    const environment = await this.tmux(['show-environment', '-t', `=${session}:`, 'CLAUDE_CONFIG_DIR']);
    return {
      paneTitle: title.join('\t'),
      lastActivityEpochSec: Number(activity ?? 0),
      screen: (await this.tmux(['capture-pane', '-p', '-e', '-t', `=${session}:`])) ?? '',
      hasRunningCommand: claude.busy,
      projectBrowser: claude.projectBrowser,
      denialPassed: claude.denialPassed,
      configDir: /^CLAUDE_CONFIG_DIR=(.+)$/m.exec(environment ?? '')?.[1] ?? null
    };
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
