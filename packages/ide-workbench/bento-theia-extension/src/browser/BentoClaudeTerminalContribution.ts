import { ApplicationShell, type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { inject, injectable } from '@theia/core/shared/inversify';
import { TerminalService } from '@theia/terminal/lib/browser/base/terminal-service';
import { type TerminalWidget } from '@theia/terminal/lib/browser/base/terminal-widget';
import { type TerminalWidgetImpl } from '@theia/terminal/lib/browser/terminal-widget-impl';
import { BentoClaudeTerminalState, CLAUDE_TERMINAL_ID } from './BentoClaudeTerminalState.js';
import { CLAUDE_IMAGE_PASTE_KEY, shouldForwardImagePaste } from './claudeImagePaste.js';
import { mainEmpty, type PanelHandlerLike, watchAreas } from './claudePanelAreas.js';
import { type ClaudePanelBridge, ClaudePanelReporter } from './claudePanelReporter.js';
import { leftOccupiedWidth, panelToVisibleWidth, resolveClaudePanelWidth, visibleToPanelWidth } from './claudePanelWidth.js';
import { reportReady } from './readyReport.js';
import { fileUri } from './nativePaths.js';
import { relayoutShellNow, relayoutWhenSettled, remeasure } from './luminoRelayout.js';
import { fitWhenSettled, startFitted } from './terminalFit.js';

const TMUX_BINARY = '/usr/bin/tmux';

interface ClaudeTerminalLaunch {
  readonly socketPath: string;
  readonly sessionName: string;
  readonly workingDirectory: string;
  /** Texto para o Claude já aberto (comentário da Revisão), pronto para o terminal. */
  readonly paste?: string;
}

interface ClaudeTerminalDetail {
  readonly visible: boolean;
  /** Largura que a pessoa deixou arrastando; null = nunca arrastou (40% da janela). */
  readonly widthPx: number | null;
  readonly launch?: ClaudeTerminalLaunch;
  readonly restart?: boolean;
}

type BentoWindow = Window & {
  __bentoClaudeTerminalState?: ClaudeTerminalDetail;
  bentoClaudePanel?: ClaudePanelBridge;
};

/**
 * Mostra o Claude Code original num TerminalWidget nativo do Theia, no painel direito (no lugar
 * do chat). O terminal só anexa numa sessão tmux preparada pelo app, então o processo continua
 * vivo ao esconder o painel ou recarregar o Theia. Nada do que é digitado ou impresso é lido.
 */
@injectable()
export class BentoClaudeTerminalContribution implements FrontendApplicationContribution {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  @inject(TerminalService)
  private readonly terminals: TerminalService;

  @inject(BentoClaudeTerminalState)
  private readonly state: BentoClaudeTerminalState;

  private busy: Promise<void> = Promise.resolve();

  /** O terminal já mostra a sessão: antes disso, o `tmux attach` ainda não lê o que chega. */
  private attached: Promise<void> = Promise.resolve();

  /** O Bento está descartando o terminal de propósito: não é o CLI fechando. */
  private replacing = false;
  /** Abrindo ou reiniciando: o painel pode aparecer recolhido no meio do caminho. */
  private working = false;

  private readonly reporter = new ClaudePanelReporter(
    {
      node: () => this.rightPanel()?.container?.node,
      shownWidth: () => this.shownWidth(),
      collapsedOutsideBento: () => this.state.active && !this.working && !this.shell.isExpanded('right'),
      relayout: () => this.relayout(),
      hide: () => void this.hide(),
      windowWidth: () => window.innerWidth,
      leftWidth: () => leftOccupiedWidth(document.getElementById('theia-left-content-panel')?.offsetWidth ?? 0),
      mainEmpty: () => mainEmpty(this.shell),
      resize: (widthPx) => this.shell.resize(visibleToPanelWidth(widthPx), 'right')
    },
    () => (window as BentoWindow).bentoClaudePanel
  );

  public onStart(): void {
    void this.state.layoutReady.then(() => reportReady('ide', (window as BentoWindow).bentoClaudePanel));
    watchAreas({
      shell: this.shell,
      mainEmpty: () => mainEmpty(this.shell),
      left: () => (this.shell as unknown as { leftPanelHandler?: PanelHandlerLike }).leftPanelHandler,
      right: () => this.rightPanel(),
      areasChanged: () => this.reporter.areasChanged(),
      relayout: () => this.relayout()
    });
    window.addEventListener('bento:claude-terminal', (rawEvent) => {
      this.enqueue((rawEvent as CustomEvent<ClaudeTerminalDetail>).detail);
    });
    // Estado enviado pelo app antes de o Theia terminar de carregar.
    const pending = (window as BentoWindow).__bentoClaudeTerminalState;
    if (pending) {
      this.enqueue(pending);
    }
  }

  /** Eventos são aplicados em ordem: alternar rápido não cria dois terminais. */
  private enqueue(detail: ClaudeTerminalDetail | undefined): void {
    if (!detail) {
      return;
    }
    this.busy = this.busy
      .then(() => this.apply(detail))
      .catch((error: unknown) => {
        console.warn('[bento] terminal do Claude', error);
        if (detail.visible) {
          this.reporter.failed(error);
        }
      });
  }

  private async apply(detail: ClaudeTerminalDetail): Promise<void> {
    await this.state.layoutReady;
    if (detail.restart) {
      this.discard();
    }
    if (!detail.visible || !detail.launch) {
      await this.hide();
      return;
    }
    this.working = true;
    try {
      await this.open(detail, detail.launch);
    } finally {
      this.working = false;
    }
  }

  private async open(detail: ClaudeTerminalDetail, launch: ClaudeTerminalLaunch): Promise<void> {
    const currentWidth = this.shownWidth() ?? null;
    const existing = this.openTerminal();
    const terminal = existing ?? (await this.addTerminal(launch));
    const shown = this.show(terminal, currentWidth, detail.widthPx);
    const settled = shown.then(() => relayoutWhenSettled(this.shell, this.rightPanel()));
    if (existing) {
      void fitWhenSettled(terminal as object, settled, () => remeasure(terminal));
    } else {
      await this.start(terminal, settled);
    }
    await shown;
    this.reporter.watch();
    reportReady('cli', (window as BentoWindow).bentoClaudePanel);
    const { paste } = launch;
    if (paste !== undefined) {
      // Fora da fila: sessão que não abre não pode segurar o painel.
      void this.attached.then(() => terminal.sendText(paste));
    }
  }

  private openTerminal(): TerminalWidget | undefined {
    const existing = this.terminals.getById(CLAUDE_TERMINAL_ID);
    return existing?.isDisposed ? undefined : existing;
  }

  private discard(): void {
    this.replacing = true;
    this.terminals.getById(CLAUDE_TERMINAL_ID)?.dispose();
    this.replacing = false;
  }

  private async start(terminal: TerminalWidget, settled: Promise<unknown>): Promise<void> {
    try {
      await startFitted(terminal, settled);
    } catch (error) {
      // Terminal sem processo não pode sobrar: o próximo clique o reusaria e nada apareceria.
      this.discard();
      await this.hide();
      throw error;
    }
  }

  /** Põe o terminal no painel, ainda sem ligar na sessão: isso espera a medida (`start`). */
  private async addTerminal(launch: ClaudeTerminalLaunch): Promise<TerminalWidget> {
    const terminal = await this.terminals.newTerminal({
      id: CLAUDE_TERMINAL_ID,
      title: 'Claude Code',
      kind: 'bento-claude',
      shellPath: TMUX_BINARY,
      shellArgs: ['-S', launch.socketPath, 'attach-session', '-t', launch.sessionName],
      cwd: fileUri(launch.workingDirectory),
      destroyTermOnClose: true,
      useServerTitle: false,
      isTransient: true
    });
    this.attached = new Promise((resolve) => {
      // O `onOutput` do Theia não avisa da primeira tela.
      const first = (terminal as TerminalWidgetImpl).getTerminal().onWriteParsed(() => {
        first.dispose();
        resolve();
      });
    });
    forwardImagePaste(terminal);
    // Marca como ativo antes de adicionar: o layout do Bento não pode mover ou fechar o widget.
    this.state.active = true;
    this.shell.addWidget(terminal, { area: 'right' });
    // `exit`, X na aba do painel ou tmux morto: o botão do Bento precisa apagar.
    terminal.onDidDispose(() => {
      if (!this.replacing && this.state.active) {
        void this.hide();
        this.reporter.closed();
      }
    });
    return terminal;
  }

  /** `currentWidth` é a largura de antes de abrir; já certa, não mexe. Foco nunca chega aqui. */
  private async show(terminal: TerminalWidget, currentWidth: number | null, saved: number | null): Promise<void> {
    this.state.active = true;
    this.rightPanel()?.container?.show?.();
    this.shell.expandPanel('right');
    await this.shell.revealWidget(terminal.id);
    await this.shell.activateWidget(terminal.id);
    // Enquanto o painel abre, o Lumino passa por larguras intermediárias: avisadas, elas trocavam a
    // largura guardada pela pessoa e o CLI voltava encolhido ao trocar de aba ou workspace.
    const widthPx = resolveClaudePanelWidth({ currentWidth, requested: this.reporter.applying(saved) });
    if (widthPx !== null) {
      // A largura só vale depois que o painel está visível e com o widget revelado.
      const panelPx = visibleToPanelWidth(widthPx);
      this.shell.resize(panelPx, 'right');
      requestAnimationFrame(() => this.shell.resize(panelPx, 'right'));
    }
  }

  private async hide(): Promise<void> {
    this.state.active = false;
    await this.shell.collapsePanel('right');
    this.rightPanel()?.container?.hide?.();
    this.relayout();
  }

  /** Largura real do painel se ele está aberto, parado (sem animação) e mostrando o CLI. */
  private shownWidth(): number | undefined {
    const panel = this.rightPanel();
    const settled = (panel?.state?.expansion ?? 'expanded') === 'expanded';
    const size = settled && this.claudeVisible() ? panel?.getLayoutData?.().size : undefined;
    // Para fora vale a largura que se vê: é a que o Bento guarda.
    return size === undefined ? undefined : panelToVisibleWidth(size);
  }

  private claudeVisible(): boolean {
    return this.openTerminal() !== undefined && this.state.active && this.shell.isExpanded('right');
  }

  /** Sem isso a área principal pode ficar por baixo do painel do Claude (ver `relayoutShell`). */
  private relayout(): void {
    relayoutShellNow(this.shell, this.rightPanel());
  }

  private rightPanel(): PanelHandlerLike | undefined {
    return (this.shell as unknown as { rightPanelHandler?: PanelHandlerLike }).rightPanelHandler;
  }
}

/**
 * Print colado com Ctrl+V (ou Ctrl+Shift+V) chega ao Claude: sem texto na área de transferência, a
 * colagem nativa vira ^V e o próprio Claude Code lê a imagem. Captura: roda antes do xterm.
 */
function forwardImagePaste(terminal: TerminalWidget): void {
  terminal.node.addEventListener(
    'paste',
    (event: ClipboardEvent) => {
      if (shouldForwardImagePaste(Array.from(event.clipboardData?.items ?? []))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        terminal.sendText(CLAUDE_IMAGE_PASTE_KEY);
      }
    },
    true
  );
}
