import { widthWorthReporting } from './claudePanelWidth.js';

/** Espera o arrasto/animação terminar antes de avisar a largura. */
const REPORT_DEBOUNCE_MS = 200;
/** Tempo para o painel assentar na largura pedida antes de voltar a avisar mudanças. */
const APPLY_SETTLE_MS = 800;

/** `window.bentoClaudePanel`, exposto pelo preload da view do Bento (só existe no app). */
export interface ClaudePanelBridge {
  reportWidth(widthPx: number): void;
  reportState(state: 'closed' | 'failed', message?: string): void;
}

export interface ClaudePanelView {
  node(): HTMLElement | undefined;
  /** Largura real do painel aberto, parado e mostrando o CLI. */
  shownWidth(): number | undefined;
  /** O CLI deveria estar à vista e o painel foi recolhido por fora do Bento. */
  collapsedOutsideBento(): boolean;
  relayout(): void;
  hide(): void;
}

/** O que o Theia conta ao Bento sobre o painel do CLI: largura, fechado ou falhou. */
export class ClaudePanelReporter {
  private lastWidth: number | null = null;
  private observer: ResizeObserver | null = null;
  private timer: number | undefined;
  /** Até quando a largura ainda está sendo aplicada (abrir, trocar de aba): medida do meio não vale. */
  private applyingUntil = 0;
  /** Recarregar o Theia descarta o terminal, mas não é a pessoa fechando o CLI. */
  private unloading = false;

  public constructor(private readonly view: ClaudePanelView, private readonly bridge: () => ClaudePanelBridge | undefined) {
    window.addEventListener('beforeunload', () => (this.unloading = true));
  }

  public applying(widthPx: number | null): void {
    this.applyingUntil = performance.now() + APPLY_SETTLE_MS;
    this.lastWidth = widthPx ?? this.lastWidth;
  }

  public closed(): void {
    if (!this.unloading) {
      this.bridge()?.reportState('closed');
    }
  }

  public failed(error: unknown): void {
    this.bridge()?.reportState('failed', error instanceof Error ? error.message : String(error));
  }

  /**
   * Toda mudança de tamanho do painel com o CLI aberto (arrasto do divisor, janela, resize do
   * próprio Bento) vira aviso ao Bento, que guarda a largura por workspace + projeto.
   */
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
  }

  private changed(): void {
    this.view.relayout();
    if (performance.now() < this.applyingUntil) {
      return;
    }
    if (this.view.collapsedOutsideBento()) {
      this.view.hide();
      this.closed();
      return;
    }
    const width = widthWorthReporting(this.view.shownWidth(), this.lastWidth);
    if (width !== null) {
      this.lastWidth = width;
      this.bridge()?.reportWidth(width);
    }
  }
}
