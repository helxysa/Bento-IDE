/** Diferença que não vale um resize (arredondamento do Lumino). */
export const PANEL_WIDTH_TOLERANCE_PX = 2;

export interface ClaudePanelWidthInput {
  /** Largura real do painel se ele já está à vista com o CLI; null se não está. */
  readonly currentWidth: number | null;
  /** Largura pedida pelo Bento: a última real do projeto (ou a devida nesta janela). */
  readonly requested: number;
}

/**
 * Largura a aplicar ao mostrar o painel do Claude, ou null para não mexer. A fonte única é a
 * largura que o Bento manda (a última medida no projeto); se a tela já está nela, nada muda.
 */
export function resolveClaudePanelWidth(input: ClaudePanelWidthInput): number | null {
  if (input.currentWidth !== null && Math.abs(input.currentWidth - input.requested) <= PANEL_WIDTH_TOLERANCE_PX) {
    return null;
  }
  return input.requested;
}

/** Medida que vale avisar ao Bento: painel aberto com o CLI, largura positiva e diferente da última. */
export function widthWorthReporting(measured: number | undefined, lastReported: number | null): number | null {
  if (measured === undefined || measured <= 0) {
    return null;
  }
  const rounded = Math.round(measured);
  if (lastReported !== null && Math.abs(rounded - lastReported) <= PANEL_WIDTH_TOLERANCE_PX) {
    return null;
  }
  return rounded;
}

/** Folga (8), respiro em volta (8) e as duas linhas da borda: o que o painel tem além do que se vê. */
const CARD_EXTRA_PX = 18;
export const visibleToPanelWidth = (visiblePx: number): number => visiblePx + CARD_EXTRA_PX;
export const panelToVisibleWidth = (panelPx: number): number => panelPx - CARD_EXTRA_PX;
/** Respiro dos dois lados, as duas folgas e a borda do CLI. */
const CARD_CHROME_PX = 34;
/** Tudo à esquerda e em volta que não é editor nem CLI. */
export const leftOccupiedWidth = (leftPanelPx: number): number => leftPanelPx + CARD_CHROME_PX;

/** Primeira abertura: fração da janela. */
const DEFAULT_WIDTH_RATIO = 0.4;
const MIN_PANEL_WIDTH_PX = 280;
/** Em tela estreita o CLI cede para o editor não sumir. */
const MIN_EDITOR_WIDTH_PX = 480;

export interface ClaudePanelTargetInput {
  /** Largura que a pessoa deixou arrastando; null = nunca arrastou. */
  readonly saved: number | null;
  readonly windowWidth: number;
  readonly leftWidth: number;
  /** Área principal sem abas e painel de baixo recolhido. */
  readonly mainEmpty?: boolean;
}

/** Largura do CLI nesta janela: a da pessoa, senão 40%; sem nada ao lado, o espaço todo. */
export function targetClaudeWidth({ saved, windowWidth, leftWidth, mainEmpty }: ClaudePanelTargetInput): number {
  if (mainEmpty) {
    return Math.round(Math.max(MIN_PANEL_WIDTH_PX, windowWidth - leftWidth));
  }
  const wanted = saved ?? windowWidth * DEFAULT_WIDTH_RATIO;
  const most = Math.max(MIN_PANEL_WIDTH_PX, windowWidth - leftWidth - MIN_EDITOR_WIDTH_PX);
  return Math.round(Math.min(most, Math.max(MIN_PANEL_WIDTH_PX, wanted)));
}
