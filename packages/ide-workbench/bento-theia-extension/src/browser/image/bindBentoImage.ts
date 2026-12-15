import { LabelProvider, OpenHandler, WidgetFactory } from '@theia/core/lib/browser';
import URI from '@theia/core/lib/common/uri';
import { type interfaces } from '@theia/core/shared/inversify';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { BentoImageOpenHandler, type ImageViewerWidgetOptions } from './BentoImageOpenHandler.js';
import { BENTO_IMAGE_VIEWER_ID, BentoImageViewerWidget } from './BentoImageViewerWidget.js';
import '../../../src/browser/style/bento-image.css';

/** Imagem abre como aba do editor; o SVG ainda abre como código pelo ícone da barra. */
export function bindBentoImage(bind: interfaces.Bind): void {
  bind(BentoImageOpenHandler).toSelf().inSingletonScope();
  bind(OpenHandler).toService(BentoImageOpenHandler);
  bind(WidgetFactory)
    .toDynamicValue(({ container }) => ({
      id: BENTO_IMAGE_VIEWER_ID,
      createWidget: (options: ImageViewerWidgetOptions) => {
        const labels = container.get(LabelProvider);
        return new BentoImageViewerWidget(new URI(options.uri), {
          files: container.get(FileService),
          iconFor: (uri) => labels.getIcon(uri),
          openAsText: (uri) => void container.get(EditorManager).open(uri, { mode: 'activate' })
        });
      }
    }))
    .inSingletonScope();
}
