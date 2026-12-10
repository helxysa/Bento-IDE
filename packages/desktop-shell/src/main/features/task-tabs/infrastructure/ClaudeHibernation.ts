import fs from 'node:fs/promises';
import { type AgentSessionProbe, claudeSessionName, claudeSessionsToHibernate, type TaskTabStatus } from '@bento/core-domain';
import { isFileNotFound } from '../../../shared/fsErrors';
import { writeJsonAtomically } from '../../../shared/jsonFile';

const SWEEP_INTERVAL_MS = 10 * 60 * 1000;

export interface ClaudeHibernationDeps {
  readonly listTabs: () => Promise<ReadonlyArray<{ readonly tmuxSessionName: string; readonly status: TaskTabStatus }>>;
  readonly probe: AgentSessionProbe;
  /** Encerra a sessão com a árvore de processos (MCPs inclusos). */
  readonly killSession: (sessionName: string) => Promise<void>;
  /** `claude-resume.json`: abas cujo Claude foi encerrado por ociosidade (0600, pasta 0700). */
  readonly markFile: string;
  readonly nowSec?: () => number;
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
    }
    if (toStop.length > 0) {
      await this.writeMarks([...new Set([...(await this.readMarks()), ...toStop])]);
    }
    return toStop;
  }

  /** Diz se o Claude da aba foi encerrado por ociosidade e apaga a marca (vale uma vez). */
  public async takeResume(tabSessionName: string): Promise<boolean> {
    const marks = await this.readMarks();
    if (!marks.includes(tabSessionName)) {
      return false;
    }
    await this.writeMarks(marks.filter((name) => name !== tabSessionName));
    return true;
  }

  private async readMarks(): Promise<string[]> {
    try {
      const parsed: unknown = JSON.parse(await fs.readFile(this.deps.markFile, 'utf-8'));
      const sessions = (parsed as { sessions?: unknown }).sessions;
      return Array.isArray(sessions) ? sessions.filter((item): item is string => typeof item === 'string') : [];
    } catch (error: unknown) {
      if (isFileNotFound(error) || error instanceof SyntaxError) {
        return [];
      }
      throw error;
    }
  }

  private writeMarks(sessions: ReadonlyArray<string>): Promise<void> {
    return writeJsonAtomically(this.deps.markFile, { version: 1, sessions });
  }
}
