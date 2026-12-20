import { WidgetOpenHandler } from '@theia/core/lib/browser/widget-open-handler';
import type URI from '@theia/core/lib/common/uri';
import { injectable } from '@theia/core/shared/inversify';
import { BENTO_IMAGE_VIEWER_ID, type BentoImageViewerWidget } from './BentoImageViewerWidget.js';
import { IMAGE_OPEN_PRIORITY, isImagePath } from './imageSource.js';

export interface ImageViewerWidgetOptions {
  readonly uri: string;
}

/** Imagem (explorador, abrir rápido, link do terminal, MCP) abre no visualizador, nunca como texto. */
@injectable()
export class BentoImageOpenHandler extends WidgetOpenHandler<BentoImageViewerWidget> {
  public readonly id = BENTO_IMAGE_VIEWER_ID;
  public readonly label = 'Visualizar imagem';

  public canHandle(uri: URI): number {
    return isImagePath(uri.scheme, uri.path.ext) ? IMAGE_OPEN_PRIORITY : 0;
  }

  protected createWidgetOptions(uri: URI): ImageViewerWidgetOptions {
    return { uri: uri.withoutFragment().withoutQuery().toString() };
  }
}
