import { ApplicationShell } from '@theia/core/lib/browser';
import { CommandRegistry } from '@theia/core/lib/common/command';
import { inject, injectable } from '@theia/core/shared/inversify';
import { isBottomTerminalId, terminalToggleAction } from './terminalToggle.js';

/**
 * Painel de baixo só com o terminal: outras views que caem lá (Problemas, Saída) são fechadas,
 * fechar o último terminal pelo X recolhe o painel, e o botão abre ou fecha conforme o terminal
 * está à vista (não só pelo painel estar aberto).
 */
@injectable()
export class BentoBottomTerminal {
  @inject(ApplicationShell)
  private readonly shell: ApplicationShell;

  @inject(CommandRegistry)
  private readonly commands: CommandRegistry;

  public bind(): void {
    this.shell.onDidAddWidget(() => this.closeNonTerminals());
    this.shell.onDidRemoveWidget(() => {
      if (this.terminalIds().length === 0 && this.shell.isExpanded('bottom')) {
        this.shell.collapsePanel('bottom');
      }
    });
  }

  public async toggle(): Promise<void> {
    const action = terminalToggleAction({
      expanded: this.shell.isExpanded('bottom'),
      currentId: this.shell.getCurrentWidget('bottom')?.id ?? null,
      terminalIds: this.terminalIds()
    });
    if (action === 'collapse') {
      this.shell.collapsePanel('bottom');
      return;
    }
    const [existing] = this.terminalIds();
    if (action === 'reveal' && existing) {
      await this.shell.revealWidget(existing);
      this.shell.expandPanel('bottom');
      return;
    }
    await this.commands.executeCommand('terminal:new:active:workspace').catch(() => this.commands.executeCommand('terminal:new'));
  }

  /** Também roda depois de restaurar o layout salvo, que não avisa cada view que volta. */
  public closeNonTerminals(): void {
    for (const widget of [...this.shell.getWidgets('bottom')]) {
      if (!isBottomTerminalId(widget.id)) {
        widget.close();
      }
    }
  }

  private terminalIds(): string[] {
    return this.shell
      .getWidgets('bottom')
      .map((widget) => widget.id)
      .filter(isBottomTerminalId);
  }
}
