import { PANEL_WIDTH_TOLERANCE_PX, targetClaudeWidth, widthWorthReporting } from './claudePanelWidth.js';

/** Espera o arrasto/animação terminar antes de avisar a largura. */
const REPORT_DEBOUNCE_MS = 200;
/** Tempo para o painel assentar na largura pedida antes de voltar a avisar mudanças. */
const APPLY_SETTLE_MS = 800;

/** `window.bentoClaudePanel`, exposto pelo preload da view do Bento (só existe no app). */
export interface ClaudePanelBridge {
  reportWidth(widthPx: number): void;
  reportState(state: 'closed' | 'failed', message?: string): void;
  reportReady?(stage: 'ide' | 'cli'): void;
}

export interface ClaudePanelView {
  node(): HTMLElement | undefined;
  /** Largura real do painel aberto, parado e mostrando o CLI. */
  shownWidth(): number | undefined;
  /** O CLI deveria estar à vista e o painel foi recolhido por fora do Bento. */
  collapsedOutsideBento(): boolean;
  relayout(): void;
  hide(): void;
  windowWidth(): number;
  leftWidth(): number;
  /** Nada aberto na área principal nem embaixo: o CLI ocupa o espaço. */
  mainEmpty(): boolean;
  resize(widthPx: number): void;
}

/**
 * Cuida da largura do painel do CLI e do que o Theia conta ao Bento. Só o arrasto da pessoa vira
 * largura guardada; qualquer outra mudança (janela, layout, bug) volta para a guardada ou os 40%.
 */
export class ClaudePanelReporter {
  private saved: number | null = null;
  /** Largura que a tela deve manter. */
  private settled: number | null = null;
  /** Largura no começo de um arrasto de divisor; null fora de arrasto. */
  private dragFrom: number | null = null;
  private observer: ResizeObserver | null = null;
  private timer: number | undefined;
  private dragTimer: number | undefined;
  private resizeTimer: number | undefined;
  /** Até quando a largura ainda está sendo aplicada (abrir, trocar de aba): medida do meio não vale. */
  private applyingUntil = 0;
  /** Recarregar o Theia descarta o terminal, mas não é a pessoa fechando o CLI. */
  private unloading = false;

  public constructor(private readonly view: ClaudePanelView, private readonly bridge: () => ClaudePanelBridge | undefined) {
    window.addEventListener('beforeunload', () => (this.unloading = true));
  }

  /** Vai mostrar o CLI: `saved` é o que o Bento guardou. Devolve a largura a aplicar. */
  public applying(saved: number | null): number {
    this.saved = saved;
    this.applyingUntil = performance.now() + APPLY_SETTLE_MS;
    this.settled = this.target();
    return this.settled;
  }

  /** Abriu ou fechou algo ao lado: a largura devida muda na hora. */
  public areasChanged(): void {
    if (this.settled !== null) {
      this.restore();
    }
  }

  public closed(): void {
    if (!this.unloading) {
      this.bridge()?.reportState('closed');
    }
  }

  public failed(error: unknown): void {
    this.bridge()?.reportState('failed', error instanceof Error ? error.message : String(error));
  }

  public watch(): void {
    const node = this.view.node();
    if (this.observer || !node || typeof ResizeObserver === 'undefined') {
      return;
    }
    this.observer = new ResizeObserver(() => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.changed(), REPORT_DEBOUNCE_MS);
    });
    this.observer.observe(node);
    // Captura na janela: o Lumino corta a propagação desses eventos no próprio divisor.
    window.addEventListener('pointerdown', (event) => this.dragStarted(event), true);
    window.addEventListener('pointerup', () => this.dragEnded(), true);
    window.addEventListener('pointercancel', () => this.dragEnded(), true);
    window.addEventListener('resize', () => {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.restore(), REPORT_DEBOUNCE_MS);
    });
  }

  private target(): number {
    return targetClaudeWidth({ saved: this.saved, windowWidth: this.view.windowWidth(), leftWidth: this.view.leftWidth(), mainEmpty: this.view.mainEmpty() });
  }

  private dragStarted(event: Event): void {
    const target = event.target as { closest?(selector: string): unknown } | null;
    if (target?.closest?.('.lm-SplitPanel-handle')) {
      // Outro arrasto logo em seguida: o fim do anterior não pode ler o meio deste.
      window.clearTimeout(this.dragTimer);
      // Com o fim do anterior pendente, o começo continua sendo o primeiro.
      this.dragFrom ??= this.view.shownWidth() ?? null;
    }
  }

  private dragEnded(): void {
    if (this.dragFrom === null) {
      return;
    }
    // O Lumino assenta o layout depois de soltar o mouse.
    window.clearTimeout(this.dragTimer);
    this.dragTimer = window.setTimeout(() => this.keepDragged(), REPORT_DEBOUNCE_MS);
  }

  /** A largura arrastada vira a escolha, dentro dos limites (painel 280px, editor 480px). */
  private keepDragged(): void {
    const from = this.dragFrom;
    this.dragFrom = null;
    // A largura cheia não é escolha de ninguém.
    if (this.view.mainEmpty()) {
      this.restore();
      return;
    }
    const width = from === null ? null : widthWorthReporting(this.view.shownWidth(), Math.round(from));
    if (width === null) {
      return;
    }
    this.saved = width;
    this.settled = this.target();
    this.saved = this.settled;
    if (Math.abs(width - this.settled) > PANEL_WIDTH_TOLERANCE_PX) {
      this.view.resize(this.settled);
    }
    this.bridge()?.reportWidth(this.settled);
  }

  /** Volta para a largura devida, sem guardar nada. */
  private restore(): void {
    const width = this.view.shownWidth();
    if (width === undefined || this.dragFrom !== null) {
      return;
    }
    this.settled = this.target();
    if (Math.abs(width - this.settled) > PANEL_WIDTH_TOLERANCE_PX) {
      this.view.resize(this.settled);
    }
  }

  private changed(): void {
    this.view.relayout();
    const applying = this.applyingUntil - performance.now();
    if (applying > 0) {
      // Ainda abrindo: confere quando assentar, para um recolhimento no meio não se perder.
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.changed(), applying);
      return;
    }
    if (this.dragFrom !== null) {
      return;
    }
    if (this.view.collapsedOutsideBento()) {
      this.view.hide();
      this.closed();
      return;
    }
    const width = this.view.shownWidth();
    if (width !== undefined && this.settled !== null && Math.abs(width - this.settled) > PANEL_WIDTH_TOLERANCE_PX) {
      this.restore();
    }
  }
}
