/**
 * Canal da view do Theia de cada aba para o main: largura real do painel do Claude CLI.
 * Arquivo só do preload da view (o da janela não pode importar o mesmo módulo, FF-14).
 */
export const CLAUDE_PANEL_IPC_CHANNELS = {
  WIDTH_REPORT: 'bento:claude-panel:width-report',
  STATE_REPORT: 'bento:claude-panel:state-report'
} as const;

/** `window.bentoClaudePanel` na view do Theia de cada aba. */
export interface IdeClaudePanelBridgeApi {
  reportWidth(widthPx: number): void;
  /** O CLI saiu da tela sem o Bento pedir, ou não conseguiu abrir. */
  reportState(state: 'closed' | 'failed', message?: string): void;
}
