import { FrontendApplicationContribution, WidgetFactory } from '@theia/core/lib/browser';
import { type interfaces } from '@theia/core/shared/inversify';
import { BentoBrowserContribution } from './BentoBrowserContribution.js';
import { BENTO_BROWSER_WIDGET_ID, BentoBrowserWidget } from './BentoBrowserWidget.js';

/** Navegador da aba como aba do editor (o Bento manda abrir pelo botão do globo). */
export function bindBentoBrowser(bind: interfaces.Bind): void {
  bind(WidgetFactory)
    .toDynamicValue(() => ({ id: BENTO_BROWSER_WIDGET_ID, createWidget: () => new BentoBrowserWidget() }))
    .inSingletonScope();
  bind(BentoBrowserContribution).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(BentoBrowserContribution);
}
