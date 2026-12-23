import fs from 'node:fs/promises';
import { type AgentSessionProbe, claudeSessionName, claudeSessionsToHibernate, type TaskTabStatus } from '@bento/core-domain';
import { isFileNotFound } from '../../../shared/fsErrors';
import { writeJsonAtomically } from '../../../shared/jsonFile';

/** Passada a cada 5 min: o Claude parado sai entre 30 e 35 min. */
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

export interface ClaudeHibernationDeps {
  readonly listTabs: () => Promise<ReadonlyArray<{ readonly id: string; readonly tmuxSessionName: string; readonly status: TaskTabStatus }>>;
  readonly probe: AgentSessionProbe;
  /** Encerra a sessão com a árvore de processos (MCPs inclusos). */
  readonly killSession: (sessionName: string) => Promise<void>;
  /** Fecha os terminais de comando da aba (a saída continua no histórico de comandos). */
  readonly closeCommandTerminals?: (tabId: string) => Promise<unknown>;
  /**
   * `claude-resume.json` (0600, pasta 0700): abas cujo Claude foi encerrado por ociosidade e abas com
   * conversa aberta pelo Bento (para voltar depois de reiniciar o PC, quando o tmux some).
   */
  readonly markFile: string;
  readonly nowSec?: () => number;
}

interface ResumeMarks {
  readonly sessions: ReadonlyArray<string>;
  readonly linked: ReadonlyArray<string>;
}

function stringList(value: unknown): ReadonlyArray<string> {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/**
 * Encerra o Claude parado de abas hibernadas (libera memória e MCPs) e lembra quais foram, para
 * a aba reabrir a conversa com `--continue` (flag oficial do CLI).
 */
export class ClaudeHibernation {
  private timer: NodeJS.Timeout | null = null;

  public constructor(private readonly deps: ClaudeHibernationDeps) {}

  public start(intervalMs = SWEEP_INTERVAL_MS): void {
    this.stop();
    this.timer = setInterval(() => void this.sweep().catch(() => undefined), intervalMs);
    this.timer.unref();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Uma passada: devolve as abas cujo Claude foi encerrado. */
  public async sweep(): Promise<string[]> {
    const tabs = await this.deps.listTabs();
    await this.forgetClosedTabs(new Set(tabs.map((tab) => tab.tmuxSessionName)));
    const hibernated = tabs.filter((tab) => tab.status === 'hibernated');
    if (hibernated.length === 0) {
      return [];
    }
    const probes = await this.deps.probe.probeAll(hibernated.map((tab) => tab.tmuxSessionName));
    const candidates = hibernated.flatMap((tab) => {
      const probe = probes.get(tab.tmuxSessionName);
      return probe ? [{ tabSessionName: tab.tmuxSessionName, tabStatus: tab.status, probe }] : [];
    });
    const now = this.deps.nowSec?.() ?? Math.floor(Date.now() / 1000);
    const toStop = claudeSessionsToHibernate(candidates, now);
    for (const name of toStop) {
      await this.deps.killSession(claudeSessionName(name));
      const tabId = hibernated.find((tab) => tab.tmuxSessionName === name)?.id;
      await (tabId ? this.deps.closeCommandTerminals?.(tabId)?.catch(() => undefined) : undefined);
    }
    if (toStop.length > 0) {
      const marks = await this.readMarks();
      await this.writeMarks({ ...marks, sessions: [...new Set([...marks.sessions, ...toStop])] });
    }
    return toStop;
  }

  /** O Bento abriu o Claude desta aba: se o tmux sumir (reinício do PC), ela volta com `--continue`. */
  public async markLinked(tabSessionName: string): Promise<void> {
    const marks = await this.readMarks();
    if (!marks.linked.includes(tabSessionName)) {
      await this.writeMarks({ ...marks, linked: [...marks.linked, tabSessionName] });
    }
  }

  public async isLinked(tabSessionName: string): Promise<boolean> {
    return (await this.readMarks()).linked.includes(tabSessionName);
  }

  /** Aba fechada não volta: a marca dela sai. */
  private async forgetClosedTabs(open: ReadonlySet<string>): Promise<void> {
    const marks = await this.readMarks();
    const linked = marks.linked.filter((name) => open.has(name));
    if (linked.length !== marks.linked.length) {
      await this.writeMarks({ ...marks, linked });
    }
  }

  /** Diz se o Claude da aba foi encerrado por ociosidade e apaga a marca (vale uma vez). */
  public async takeResume(tabSessionName: string): Promise<boolean> {
    const marks = await this.readMarks();
    if (!marks.sessions.includes(tabSessionName)) {
      return false;
    }
    await this.writeMarks({ ...marks, sessions: marks.sessions.filter((name) => name !== tabSessionName) });
    return true;
  }

  private async readMarks(): Promise<ResumeMarks> {
    try {
      const parsed = JSON.parse(await fs.readFile(this.deps.markFile, 'utf-8')) as { sessions?: unknown; linked?: unknown };
      return { sessions: stringList(parsed.sessions), linked: stringList(parsed.linked) };
    } catch (error: unknown) {
      if (isFileNotFound(error) || error instanceof SyntaxError) {
        return { sessions: [], linked: [] };
      }
      throw error;
    }
  }

  private writeMarks(marks: ResumeMarks): Promise<void> {
    return writeJsonAtomically(this.deps.markFile, { version: 1, ...marks });
  }
}
