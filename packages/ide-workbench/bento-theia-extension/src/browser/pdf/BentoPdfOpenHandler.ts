import { WidgetOpenHandler } from '@theia/core/lib/browser/widget-open-handler';
import type URI from '@theia/core/lib/common/uri';
import { injectable } from '@theia/core/shared/inversify';
import { BENTO_PDF_VIEWER_ID, type BentoPdfViewerWidget } from './BentoPdfViewerWidget.js';
import { isPdfPath, PDF_OPEN_PRIORITY } from './pdfSource.js';

export interface PdfViewerWidgetOptions {
  readonly uri: string;
}

/** `.pdf` (explorador, abrir rápido, link do terminal) abre no visualizador, nunca como texto. */
@injectable()
export class BentoPdfOpenHandler extends WidgetOpenHandler<BentoPdfViewerWidget> {
  public readonly id = BENTO_PDF_VIEWER_ID;
  public readonly label = 'Visualizar PDF';

  public canHandle(uri: URI): number {
    return isPdfPath(uri.scheme, uri.path.ext) ? PDF_OPEN_PRIORITY : 0;
  }

  protected createWidgetOptions(uri: URI): PdfViewerWidgetOptions {
    return { uri: uri.withoutFragment().withoutQuery().toString() };
  }
}
