import { ApplicationShell, type FrontendApplicationContribution, MessageLoop, Widget } from '@theia/core/lib/browser';
import { type TabBarToolbarContribution, type TabBarToolbarRegistry } from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { type CommandContribution, type CommandRegistry } from '@theia/core/lib/common/command';
import { OS } from '@theia/core/lib/common/os';
import { inject, injectable } from '@theia/core/shared/inversify';
import { TerminalService } from '@theia/terminal/lib/browser/base/terminal-service';
import { type TerminalWidget } from '@theia/terminal/lib/browser/base/terminal-widget';
import { type TerminalWidgetImpl } from '@theia/terminal/lib/browser/terminal-widget-impl';
import { commandTerminalId, isCommandTerminalId } from './commandMirror.js';
import { followConsoleResize } from './consoleResize.js';
import { isBottomTerminalId } from './terminalToggle.js';
import { keepTerminalFitting, type FittableTerminal } from './terminalFit.js';
import { guardTerminalRendering, type TerminalInternals } from './terminalWebgl.js';

const TMUX_BINARY = '/usr/bin/tmux';

interface MirrorSession {
  readonly sessionName: string;
  readonly title: string;
}

/** `window.bentoCommandMirror`, exposto pelo preload da view do Bento (só existe dentro do app). */
interface BentoCommandMirrorApi {
  onOpened(listener: (session: MirrorSession) => void): () => void;
  /** Ausente em app antigo: o terminal fechado pelo main só fica parado na aba. */
  onClosed?(listener: (sessionName: string) => void): () => void;
  list(): Promise<{ readonly socketPath: string; readonly sessions: ReadonlyArray<MirrorSession> } | null>;
  close(sessionName: string | null): Promise<void>;
}

export const CLOSE_ALL_TERMINALS = { id: 'bento.terminals.closeAll', label: 'Fechar todos os terminais' };
export const CLOSE_COMMAND_TERMINALS = { id: 'bento.terminals.closeClaudeCommands', label: 'Fechar terminais dos comandos do Claude' };

/**
 * Cada comando que o Claude roda vira uma aba de terminal no painel de baixo, anexada à sessão tmux
 * que o main abriu na pasta do comando. Abre sem tirar o foco; fechar a aba encerra a sessão.
 */
@injectable()
export class BentoCommandMirrorContribution implements FrontendApplicationContribution, CommandContribution, TabBarToolbarContribution {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  @inject(TerminalService)
  private readonly terminals: TerminalService;

  private socketPath: string | null = null;
  private unloading = false;
  private queue: Promise<void> = Promise.resolve();

  private get api(): BentoCommandMirrorApi | undefined {
    return (window as Window & { bentoCommandMirror?: BentoCommandMirrorApi }).bentoCommandMirror;
  }

  public onStart(): void {
    window.addEventListener('beforeunload', () => {
      this.unloading = true;
    });
    this.api?.onOpened((session) => this.enqueue(session, true));
    // Fechado no main (limite de terminais da aba): a aba do terminal sai junto.
    this.api?.onClosed?.((sessionName) => this.terminals.getById(commandTerminalId(sessionName))?.dispose());
    // Terminais de comando sem WebGL; os outros (Claude incluído) sobrevivem à perda do contexto.
    const guard = (widget: TerminalWidget) => {
      guardTerminalRendering(widget as unknown as TerminalInternals, isCommandTerminalId(widget.id));
      followConsoleResize((widget as TerminalWidgetImpl).getTerminal(), OS.backend.isWindows);
      // E todo terminal refaz o ajuste quando a célula muda de tamanho (R85).
      keepTerminalFitting(widget as unknown as FittableTerminal, () => MessageLoop.sendMessage(widget as unknown as Widget, Widget.ResizeMessage.UnknownSize));
    };
    this.terminals.all.forEach(guard);
    this.terminals.onDidCreateTerminal(guard);
  }

  /** Terminais que já estavam abertos (view recarregada ou acordando da hibernação). */
  public async onDidInitializeLayout(): Promise<void> {
    const state = await this.api?.list().catch(() => null);
    this.socketPath = state?.socketPath ?? this.socketPath;
    for (const session of state?.sessions ?? []) {
      this.enqueue(session, false);
    }
  }

  public registerCommands(registry: CommandRegistry): void {
    registry.registerCommand(CLOSE_ALL_TERMINALS, { execute: () => this.closeWhere(isBottomTerminalId) });
    registry.registerCommand(CLOSE_COMMAND_TERMINALS, { execute: () => this.closeWhere(isCommandTerminalId) });
  }

  public registerToolbarItems(registry: TabBarToolbarRegistry): void {
    const onTerminal = (widget?: { readonly id: string }) => widget !== undefined && isBottomTerminalId(widget.id);
    registry.registerItem({ id: CLOSE_COMMAND_TERMINALS.id, command: CLOSE_COMMAND_TERMINALS.id, icon: 'codicon codicon-clear-all', tooltip: CLOSE_COMMAND_TERMINALS.label, isVisible: onTerminal, priority: 1 });
    registry.registerItem({ id: CLOSE_ALL_TERMINALS.id, command: CLOSE_ALL_TERMINALS.id, icon: 'codicon codicon-close-all', tooltip: CLOSE_ALL_TERMINALS.label, isVisible: onTerminal, priority: 2 });
  }

  private enqueue(session: MirrorSession, reveal: boolean): void {
    this.queue = this.queue
      .then(() => this.attach(session, reveal))
      .catch((error: unknown) => console.warn('[bento] terminal de comando', error));
  }

  private async attach(session: MirrorSession, reveal: boolean): Promise<void> {
    const id = commandTerminalId(session.sessionName);
    const existing = this.terminals.getById(id);
    const terminal = existing && !existing.isDisposed ? existing : await this.create(id, session);
    if (terminal && reveal) {
      this.shell.expandPanel('bottom');
      await this.shell.revealWidget(terminal.id);
    }
  }

  private async create(id: string, session: MirrorSession): Promise<TerminalWidget | null> {
    this.socketPath ??= (await this.api?.list().catch(() => null))?.socketPath ?? null;
    if (!this.socketPath) {
      return null;
    }
    const terminal = await this.terminals.newTerminal({
      id,
      title: session.title,
      kind: 'bento-command',
      shellPath: TMUX_BINARY,
      shellArgs: ['-S', this.socketPath, 'attach-session', '-t', session.sessionName],
      destroyTermOnClose: true,
      useServerTitle: false,
      isTransient: true
    });
    await terminal.start();
    terminal.title.iconClass = 'codicon codicon-run';
    terminal.title.caption = `Comando do Claude: ${session.title}`;
    // Fechar a aba encerra o terminal do comando; recarregar a view não.
    terminal.disposed.connect(() => {
      if (!this.unloading) {
        void this.api?.close(session.sessionName).catch(() => undefined);
      }
    });
    this.shell.addWidget(terminal, { area: 'bottom' });
    return terminal;
  }

  /** Fecha as abas de terminal que casam e encerra, no main, todos os terminais de comando da aba. */
  private async closeWhere(matches: (widgetId: string) => boolean): Promise<void> {
    for (const widget of this.shell.getWidgets('bottom').filter((candidate) => matches(candidate.id))) {
      widget.close();
    }
    // Também os que estão abertos no main sem aba à vista (a view recarregou no meio).
    await this.api?.close(null).catch(() => undefined);
  }
}
