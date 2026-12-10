import { FrontendApplicationContribution, LabelProvider, OpenerService, OpenHandler, open, WidgetFactory } from '@theia/core/lib/browser';
import { CoreMarkdownRenderer, type MarkdownRenderer } from '@theia/core/lib/browser/markdown-rendering/markdown-renderer';
import { TabBarToolbarContribution } from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { CommandContribution } from '@theia/core/lib/common/command';
import URI from '@theia/core/lib/common/uri';
import { type interfaces } from '@theia/core/shared/inversify';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { BentoMarkdownContribution } from './BentoMarkdownContribution.js';
import { BentoMarkdownOpenHandler, type MarkdownPreviewWidgetOptions } from './BentoMarkdownOpenHandler.js';
import { BENTO_MARKDOWN_PREVIEW_ID, BentoMarkdownPreviewWidget } from './BentoMarkdownPreviewWidget.js';
import '../../../src/browser/style/bento-markdown.css';

/** `.md` abre renderizado por padrão (lápis para editar) e o editor quebra linha por padrão. */
export function bindBentoMarkdown(bind: interfaces.Bind): void {
  bind(BentoMarkdownOpenHandler).toSelf().inSingletonScope();
  bind(OpenHandler).toService(BentoMarkdownOpenHandler);
  bind(WidgetFactory)
    .toDynamicValue(({ container }) => ({
      id: BENTO_MARKDOWN_PREVIEW_ID,
      createWidget: (options: MarkdownPreviewWidgetOptions) => {
        const labels = container.get(LabelProvider);
        const opener = container.get<OpenerService>(OpenerService);
        return new BentoMarkdownPreviewWidget(new URI(options.uri), {
          renderer: container.get<MarkdownRenderer>(CoreMarkdownRenderer),
          files: container.get(FileService),
          iconFor: (uri) => labels.getIcon(uri),
          openLink: (uri) => void open(opener, uri).catch(() => undefined)
        });
      }
    }))
    .inSingletonScope();
  bind(BentoMarkdownContribution).toSelf().inSingletonScope();
  bind(CommandContribution).toService(BentoMarkdownContribution);
  bind(TabBarToolbarContribution).toService(BentoMarkdownContribution);
  bind(FrontendApplicationContribution).toService(BentoMarkdownContribution);
}
