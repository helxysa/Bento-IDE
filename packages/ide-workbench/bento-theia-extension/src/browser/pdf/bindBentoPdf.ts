import { LabelProvider, OpenHandler, WidgetFactory } from '@theia/core/lib/browser';
import URI from '@theia/core/lib/common/uri';
import { type interfaces } from '@theia/core/shared/inversify';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { BentoPdfOpenHandler, type PdfViewerWidgetOptions } from './BentoPdfOpenHandler.js';
import { BENTO_PDF_VIEWER_ID, BentoPdfViewerWidget } from './BentoPdfViewerWidget.js';
import '../../../src/browser/style/bento-pdf.css';

/** `.pdf` abre como aba do editor no visualizador nativo do Chromium. */
export function bindBentoPdf(bind: interfaces.Bind): void {
  bind(BentoPdfOpenHandler).toSelf().inSingletonScope();
  bind(OpenHandler).toService(BentoPdfOpenHandler);
  bind(WidgetFactory)
    .toDynamicValue(({ container }) => ({
      id: BENTO_PDF_VIEWER_ID,
      createWidget: (options: PdfViewerWidgetOptions) => {
        const labels = container.get(LabelProvider);
        return new BentoPdfViewerWidget(new URI(options.uri), {
          files: container.get(FileService),
          iconFor: (uri) => labels.getIcon(uri)
        });
      }
    }))
    .inSingletonScope();
}
