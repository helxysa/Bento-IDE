/** Aba de terminal de um comando do Claude: começa com `terminal-` para o painel de baixo a tratar como terminal. */
const PREFIX = 'terminal-bento-cmd-';

export function commandTerminalId(sessionName: string): string {
  return `${PREFIX}${sessionName}`;
}

export function isCommandTerminalId(widgetId: string): boolean {
  return widgetId.startsWith(PREFIX);
}
