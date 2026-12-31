import { ApplicationShell, type FrontendApplicationContribution, type Widget } from '@theia/core/lib/browser';
import { inject, injectable } from '@theia/core/shared/inversify';
import { applyCardSpacing, CARD_GAP_PX } from './cardSpacing.js';

const AREA_SPLITS = new Set(['theia-left-right-split-panel', 'theia-bottom-split-panel']);

interface SplitLayoutLike extends Iterable<Widget> {
  spacing: number;
  readonly handles: ReadonlyArray<HTMLElement>;
  readonly parent: Widget | null;
}

/** Os layouts dos splits das áreas, andando pela árvore de widgets do shell. */
function areaSplits(widget: Widget): SplitLayoutLike[] {
  const layout = widget.layout as unknown as SplitLayoutLike | null;
  if (!layout) {
    return [];
  }
  const own = AREA_SPLITS.has(widget.node.id) && 'spacing' in layout ? [layout] : [];
  return [...own, ...[...layout].flatMap(areaSplits)];
}

/** Cartões: a folga entre as áreas é do Lumino (para ele medir certo); o resto é CSS. */
@injectable()
export class BentoCardsContribution implements FrontendApplicationContribution {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  public onStart(): void {
    const layouts = areaSplits(this.shell);
    applyCardSpacing(layouts, CARD_GAP_PX);
    for (const layout of layouts) {
      layout.parent?.fit();
    }
  }
}
