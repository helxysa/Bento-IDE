import { ApplicationShell, type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { type TabBarToolbarContribution, type TabBarToolbarRegistry } from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { type CommandContribution, type CommandRegistry } from '@theia/core/lib/common/command';
import { inject, injectable } from '@theia/core/shared/inversify';
import { BentoCommandHistoryWidget } from './BentoCommandHistoryWidget.js';
import { historyEntries } from './commandHistory.js';
import { type PendingActions } from './commandHistoryPending.js';
import { isBottomTerminalId } from './terminalToggle.js';

/** Parte de `window.bentoCommandMirror` com o histórico (app antigo não tem: o painel não aparece). */
interface BentoCommandHistoryApi {
  historyList?(): Promise<unknown>;
  historyOutput?(entryId: string): Promise<string | null>;
  onHistoryChanged?(listener: () => void): () => void;
  /** Ausentes em app antigo: o topo "Interrompidos pelo desligamento" não aparece. */
  historyRerun?(entryId: string): Promise<boolean>;
  historyAutoRestart?(entryId: string, on: boolean): Promise<boolean>;
}

export const SHOW_COMMAND_HISTORY = { id: 'bento.commandHistory.show', label: 'Mostrar comandos que o Claude rodou' };

/** Painel "Comandos" no painel de baixo, ao lado dos terminais; a lista vem do main a cada comando. */
@injectable()
export class BentoCommandHistoryContribution implements FrontendApplicationContribution, CommandContribution, TabBarToolbarContribution {
  @inject(ApplicationShell)
  private readonly shell!: ApplicationShell;

  private widgetInstance: BentoCommandHistoryWidget | undefined;

  private get api(): BentoCommandHistoryApi | undefined {
    const api = (window as Window & { bentoCommandMirror?: BentoCommandHistoryApi }).bentoCommandMirror;
    return api?.historyList && api.historyOutput ? api : undefined;
  }

  public get widget(): BentoCommandHistoryWidget {
    this.widgetInstance ??= new BentoCommandHistoryWidget({
      list: async () => historyEntries(await this.api?.historyList?.()),
      output: async (entryId) => (await this.api?.historyOutput?.(entryId)) ?? null,
      ...this.pendingActions()
    });
    return this.widgetInstance;
  }

  private pendingActions(): { readonly pending?: PendingActions } {
    const api = this.api;
    if (!api?.historyRerun || !api.historyAutoRestart) {
      return {};
    }
    const refreshAfter = async (done: Promise<boolean>): Promise<boolean> => {
      const ok = await done.catch(() => false);
      await this.widget.refresh();
      return ok;
    };
    return {
      pending: {
        rerun: (entryId) => refreshAfter(api.historyRerun?.(entryId) ?? Promise.resolve(false)),
        setAutoRestart: (entryId, on) => refreshAfter(api.historyAutoRestart?.(entryId, on) ?? Promise.resolve(false))
      }
    };
  }

  public onStart(): void {
    this.api?.onHistoryChanged?.(() => void this.widget.refresh());
  }

  public async onDidInitializeLayout(): Promise<void> {
    if (!this.api) {
      return;
    }
    if (!this.widget.isAttached) {
      this.shell.addWidget(this.widget, { area: 'bottom' });
    }
    await this.widget.refresh();
  }

  public registerCommands(registry: CommandRegistry): void {
    registry.registerCommand(SHOW_COMMAND_HISTORY, {
      isEnabled: () => this.api !== undefined,
      execute: async () => {
        if (!this.widget.isAttached) {
          this.shell.addWidget(this.widget, { area: 'bottom' });
        }
        this.shell.expandPanel('bottom');
        await this.shell.activateWidget(this.widget.id);
        await this.widget.refresh();
      }
    });
  }

  public registerToolbarItems(registry: TabBarToolbarRegistry): void {
    registry.registerItem({
      id: SHOW_COMMAND_HISTORY.id,
      command: SHOW_COMMAND_HISTORY.id,
      icon: 'codicon codicon-history',
      tooltip: SHOW_COMMAND_HISTORY.label,
      isVisible: (widget?: { readonly id: string }) => widget !== undefined && isBottomTerminalId(widget.id),
      priority: 0
    });
  }
}
