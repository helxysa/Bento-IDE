import { WidgetOpenHandler, type WidgetOpenerOptions } from '@theia/core/lib/browser/widget-open-handler';
import type URI from '@theia/core/lib/common/uri';
import { injectable } from '@theia/core/shared/inversify';
import { BENTO_MARKDOWN_PREVIEW_ID, type BentoMarkdownPreviewWidget } from './BentoMarkdownPreviewWidget.js';

const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown']);

export const isMarkdownUri = (uri: URI | undefined): boolean =>
  !!uri && uri.scheme === 'file' && MARKDOWN_EXTENSIONS.has(uri.path.ext.toLowerCase());

/** Acima do editor de texto (100): `.md` abre renderizado. Com linha/seleção pedida, vai para o editor. */
const PREVIEW_PRIORITY = 200;

export interface MarkdownPreviewWidgetOptions {
  readonly uri: string;
}

@injectable()
export class BentoMarkdownOpenHandler extends WidgetOpenHandler<BentoMarkdownPreviewWidget> {
  public readonly id = BENTO_MARKDOWN_PREVIEW_ID;
  public readonly label = 'Visualizar Markdown';

  public canHandle(uri: URI, options?: WidgetOpenerOptions & { selection?: unknown }): number {
    return isMarkdownUri(uri) && !options?.selection ? PREVIEW_PRIORITY : 0;
  }

  protected createWidgetOptions(uri: URI): MarkdownPreviewWidgetOptions {
    return { uri: uri.withoutFragment().toString() };
  }
}
