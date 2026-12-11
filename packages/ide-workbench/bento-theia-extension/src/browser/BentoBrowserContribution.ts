import { ApplicationShell, type FrontendApplicationContribution, WidgetManager } from '@theia/core/lib/browser';
import { inject, injectable } from '@theia/core/shared/inversify';
import { BENTO_BROWSER_WIDGET_ID } from './BentoBrowserWidget.js';

/** `manual`: globo; `auto`: o Claude começou a usar o navegador da aba. `true` = versão antiga (globo). */
type PendingBrowser = 'manual' | 'auto' | boolean;
type BentoWindow = Window & { __bentoPendingBrowser?: PendingBrowser };

/**
 * Abre o navegador da aba como aba do editor quando o Bento pede. Pelo globo, ativa a aba (foco).
 * Automático (o Claude conectou no navegador): só abre se ainda não está aberta, sem roubar o foco
 * nem trocar a aba do editor que a pessoa está vendo. Pedidos feitos antes de o layout do Theia
 * ficar pronto ficam em `__bentoPendingBrowser`.
 */
@injectable()
export class BentoBrowserContribution implements FrontendApplicationContribution {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  @inject(WidgetManager)
  private readonly widgets: WidgetManager;

  /** Pedidos em fila: vários avisos seguidos do Claude não adicionam a aba duas vezes. */
  private busy: Promise<void> = Promise.resolve();

  public onDidInitializeLayout(): void {
    window.addEventListener('bento:open-browser', (event) => {
      this.enqueue((event as CustomEvent<{ auto?: boolean } | null>).detail?.auto === true);
    });
    const pending = (window as BentoWindow).__bentoPendingBrowser;
    if (pending) {
      this.enqueue(pending === 'auto');
    }
  }

  private enqueue(auto: boolean): void {
    this.busy = this.busy.then(() => this.open(auto)).catch(() => undefined);
  }

  private async open(auto: boolean): Promise<void> {
    (window as BentoWindow).__bentoPendingBrowser = false;
    const widget = await this.widgets.getOrCreateWidget(BENTO_BROWSER_WIDGET_ID);
    if (auto && widget.isAttached) {
      return;
    }
    if (!widget.isAttached) {
      await this.shell.addWidget(widget, { area: 'main' });
    }
    await (auto ? this.shell.revealWidget(widget.id) : this.shell.activateWidget(widget.id));
  }
}
