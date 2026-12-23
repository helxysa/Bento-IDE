import path from 'node:path';
import {
  commandSessionName,
  commandSessionsOverLimit,
  commandTitle,
  isCommandSessionOf,
  isReadOnlyCommand,
  type TerminalSessionGateway,
  type ToolsSettingsDto
} from '@bento/core-domain';
import { type CommandMirrorSessionDto } from '../../../../shared/contracts/command-mirror-ipc';
import { type CommandHookEvent, parseCommandHookEvent } from './CommandHookEvent';
import { type ClaudeTaskOutputs, commandLineRuns } from './ClaudeTaskOutputs';
import { type CommandRecord } from './CommandHistory';
import { MirrorRun, type MirrorTab } from './MirrorRun';

const POLL_MS = 150;
/** Pedido de permissão esquecido: o comando que nunca rodou deixa de ser procurado. */
const WAIT_LIMIT_MS = 30 * 60_000;

export interface CommandMirrorDeps {
  readonly settings: () => Promise<ToolsSettingsDto>;
  readonly tabOf: (tabId: string) => Promise<MirrorTab | null>;
  readonly outputs: ClaudeTaskOutputs;
  readonly terminals: Pick<TerminalSessionGateway, 'ensureSession' | 'killSession' | 'listSessions'>;
  /** Pasta 0700 dos arquivos de espelho (some com o comando). */
  readonly directory: string;
  /** Roteiro do terminal de comando (`MIRROR_TERMINAL_SCRIPT`). */
  readonly scriptPath: string;
  /** Avisa a view da aba que um terminal novo abriu. */
  readonly opened: (tabId: string, session: CommandMirrorSessionDto) => void;
  /** Avisa a view da aba que um terminal fechou pelo main (limite por aba, hibernação). */
  readonly closed?: (tabId: string, sessionName: string) => void;
  /** Histórico da aba (painel "Comandos"); `recorded` avisa a view para atualizar a lista. */
  readonly history?: { record(tabId: string, record: CommandRecord, output: string): Promise<void> };
  readonly recorded?: (tabId: string) => void;
  /** Terminais de comando por aba (padrão `COMMAND_SESSION_LIMIT`). */
  readonly limit?: number;
  readonly now?: () => number;
}

interface Waiting {
  readonly tabId: string;
  readonly event: CommandHookEvent;
  readonly since: number;
  /** Comando só de leitura: concorre pelo arquivo, mas não abre terminal. */
  readonly silent: boolean;
}

/**
 * Espelho ao vivo dos comandos do Claude: cada comando abre um terminal no Code, na pasta onde
 * roda, com a saída que o próprio Claude grava. Nada no comando muda; falha aqui só deixa de espelhar.
 */
export class CommandMirror {
  private readonly waiting = new Map<string, Waiting>();
  private readonly runs = new Map<string, MirrorRun>();
  private readonly taken = new Set<string>();
  private readonly titles = new Map<string, string>();
  private readonly counters = new Map<string, number>();
  /** Fim que chegou enquanto o terminal do comando ainda abria. */
  private readonly earlyEnds = new Map<string, CommandHookEvent>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private events: Promise<void> = Promise.resolve();

  public constructor(private readonly deps: CommandMirrorDeps) {}

  /** Corpo do hook; nunca lança (o hook já respondeu). */
  public handle(tabId: string, raw: unknown): void {
    const event = parseCommandHookEvent(raw);
    if (event) {
      // Em ordem de chegada: o fim de um comando nunca é tratado antes do começo dele.
      this.events = this.events.then(() => this.dispatch(tabId, event)).catch(() => undefined);
    }
  }

  /** Terminais de comando abertos da aba (a view reaparece depois de hibernar ou recarregar). */
  public async list(tabId: string): Promise<CommandMirrorSessionDto[]> {
    const tab = await this.deps.tabOf(tabId);
    if (!tab) {
      return [];
    }
    const names = (await this.deps.terminals.listSessions()).filter((name) => isCommandSessionOf(tab.tmuxSessionName, name));
    return names.map((sessionName) => ({ sessionName, title: this.titles.get(sessionName) ?? 'comando' }));
  }

  /** Fecha um terminal de comando da aba (ou todos, sem nome). */
  public async close(tabId: string, sessionName: string | null): Promise<number> {
    const targets = (await this.list(tabId)).map((session) => session.sessionName).filter((name) => sessionName === null || name === sessionName);
    for (const name of targets) {
      await this.closeSession(name);
    }
    return targets.length;
  }

  private async closeSession(name: string): Promise<void> {
    await this.runs.get(name)?.discard();
    this.runs.delete(name);
    this.titles.delete(name);
    await this.deps.terminals.killSession(name);
  }

  /** Passou de 10 terminais na aba: os mais antigos (terminados primeiro) fecham e somem da view. */
  private async trim(tabId: string, tabSessionName: string): Promise<void> {
    const over = commandSessionsOverLimit(tabSessionName, await this.deps.terminals.listSessions(), new Set(this.runs.keys()), this.deps.limit);
    for (const name of over) {
      await this.closeSession(name);
      this.deps.closed?.(tabId, name);
    }
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private async dispatch(tabId: string, event: CommandHookEvent): Promise<void> {
    if (event.phase === 'start') {
      await this.onStart(tabId, event);
      return;
    }
    await this.onEnd(tabId, event);
  }

  private async onStart(tabId: string, event: CommandHookEvent): Promise<void> {
    const settings = await this.deps.settings();
    if (!settings.commandMirror) {
      return;
    }
    const silent = !settings.mirrorReadOnlyCommands && isReadOnlyCommand(event.command);
    this.waiting.set(event.toolUseId, { tabId, event, since: this.now(), silent });
    this.timer ??= setInterval(() => void this.poll(), POLL_MS);
  }

  private async onEnd(tabId: string, event: CommandHookEvent): Promise<void> {
    const waiting = this.waiting.get(event.toolUseId);
    this.waiting.delete(event.toolUseId);
    const run = [...this.runs.values()].find((candidate) => candidate.toolUseId === event.toolUseId);
    if (run) {
      await run.end(event);
      return;
    }
    if (waiting && !waiting.silent) {
      // Rápido demais para o arquivo ser lido ao vivo: mostra o que o Claude recebeu.
      const started = await this.openRun(tabId, waiting.event, null);
      await started?.end(event);
      return;
    }
    if (!waiting) {
      this.earlyEnds.set(event.toolUseId, event);
      setTimeout(() => this.earlyEnds.delete(event.toolUseId), 10_000);
    }
  }

  /** Procura, para cada comando à espera, o arquivo de saída que o Claude criou para ele. */
  private async poll(): Promise<void> {
    if (this.polling) {
      return;
    }
    this.polling = true;
    try {
      this.expire();
      for (const [sessionId, group] of this.groupsBySession()) {
        await this.matchSession(sessionId, group);
      }
      if (this.waiting.size === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    } finally {
      this.polling = false;
    }
  }

  private expire(): void {
    for (const [id, waiting] of this.waiting) {
      if (this.now() - waiting.since > WAIT_LIMIT_MS) {
        this.waiting.delete(id);
      }
    }
  }

  private groupsBySession(): Map<string, Waiting[]> {
    const groups = new Map<string, Waiting[]>();
    for (const waiting of this.waiting.values()) {
      groups.set(waiting.event.sessionId, [...(groups.get(waiting.event.sessionId) ?? []), waiting]);
    }
    return groups;
  }

  private async matchSession(sessionId: string, group: ReadonlyArray<Waiting>): Promise<void> {
    const dir = await this.deps.outputs.tasksDir(sessionId);
    if (!dir) {
      return;
    }
    const since = Math.min(...group.map((waiting) => waiting.since)) - 1000;
    const remaining = [...group];
    for (const file of await this.deps.outputs.newOutputs(dir, since, this.taken)) {
      const line = await this.deps.outputs.writerCommandLine(file);
      if (line === null) {
        continue;
      }
      this.taken.add(file);
      const match = remaining.find((waiting) => commandLineRuns(line, waiting.event.command));
      if (match) {
        remaining.splice(remaining.indexOf(match), 1);
        this.waiting.delete(match.event.toolUseId);
        await (match.silent ? Promise.resolve() : this.openRun(match.tabId, match.event, file));
      }
    }
  }

  private async openRun(tabId: string, event: CommandHookEvent, claudeFile: string | null): Promise<MirrorRun | null> {
    const tab = await this.deps.tabOf(tabId);
    if (!tab) {
      return null;
    }
    const sessionName = commandSessionName(tab.tmuxSessionName, await this.nextNumber(tab.tmuxSessionName));
    const title = commandTitle(event.command);
    const run = await MirrorRun.open({
      tab,
      event,
      sessionName,
      claudeFile,
      file: path.join(this.deps.directory, `${sessionName}.log`),
      scriptPath: this.deps.scriptPath,
      terminals: this.deps.terminals,
      onFinished: () => this.runs.delete(sessionName),
      record: (record, output) => void this.deps.history?.record(tabId, record, output).then(() => this.deps.recorded?.(tabId))
    });
    this.runs.set(sessionName, run);
    this.titles.set(sessionName, title);
    this.deps.opened(tabId, { sessionName, title });
    await this.trim(tabId, tab.tmuxSessionName).catch(() => undefined);
    const early = this.earlyEnds.get(event.toolUseId);
    if (early) {
      this.earlyEnds.delete(event.toolUseId);
      await run.end(early);
    }
    return run;
  }

  private async nextNumber(tabSessionName: string): Promise<number> {
    let last = this.counters.get(tabSessionName);
    if (last === undefined) {
      const listed = (await this.deps.terminals.listSessions()).filter((name) => isCommandSessionOf(tabSessionName, name));
      last = Math.max(0, ...listed.map((name) => Number(/_cmd(\d+)$/.exec(name)?.[1] ?? 0)));
    }
    this.counters.set(tabSessionName, last + 1);
    return last + 1;
  }

}
