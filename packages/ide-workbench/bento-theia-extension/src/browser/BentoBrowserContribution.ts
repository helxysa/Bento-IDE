import { ApplicationShell, type FrontendApplicationContribution, WidgetManager } from '@theia/core/lib/browser';
import { inject, injectable } from '@theia/core/shared/inversify';
import { BENTO_BROWSER_WIDGET_ID } from './BentoBrowserWidget.js';

type BentoWindow = Window & { __bentoPendingBrowser?: boolean };

/**
 * Abre o navegador da aba como aba do editor quando o Bento pede (botão do globo). Pedidos
 * feitos antes de o layout do Theia ficar pronto ficam em `__bentoPendingBrowser`.
 */
@injectable()
export class BentoBrowserContribution implements FrontendApplicationContribution {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  @inject(WidgetManager)
  private readonly widgets: WidgetManager;

  public onDidInitializeLayout(): void {
    window.addEventListener('bento:open-browser', () => void this.open());
    if ((window as BentoWindow).__bentoPendingBrowser) {
      void this.open();
    }
  }

  private async open(): Promise<void> {
    (window as BentoWindow).__bentoPendingBrowser = false;
    const widget = await this.widgets.getOrCreateWidget(BENTO_BROWSER_WIDGET_ID);
    if (!widget.isAttached) {
      await this.shell.addWidget(widget, { area: 'main' });
    }
    await this.shell.activateWidget(widget.id);
  }
}
