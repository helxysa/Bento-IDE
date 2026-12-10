import { injectable } from '@theia/core/shared/inversify';

/** Id fixo do widget do terminal do Claude Code (um por aba/frontend). */
export const CLAUDE_TERMINAL_ID = 'bento-claude-cli';

/**
 * Estado compartilhado entre o terminal do Claude e o layout do Bento. O Bento esconde o painel
 * direito do Theia; enquanto o terminal do Claude está ativo, esse painel precisa ficar visível.
 */
@injectable()
export class BentoClaudeTerminalState {
  public active = false;

  public readonly widgetId = CLAUDE_TERMINAL_ID;

  private resolveLayoutReady: () => void = () => undefined;

  public readonly layoutReady: Promise<void> = new Promise<void>((resolve) => {
    this.resolveLayoutReady = resolve;
  });

  public markLayoutReady(): void {
    this.resolveLayoutReady();
  }
}
