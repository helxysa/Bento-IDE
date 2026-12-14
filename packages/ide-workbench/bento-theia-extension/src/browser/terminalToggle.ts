/** Terminal comum do Theia (`terminal-<n>`). O Claude CLI fica no painel direito com outro id. */
export function isBottomTerminalId(widgetId: string): boolean {
  return widgetId.startsWith('terminal-');
}

export interface BottomPanelState {
  readonly expanded: boolean;
  /** Id da aba à vista no painel de baixo. */
  readonly currentId: string | null;
  readonly terminalIds: ReadonlyArray<string>;
}

export type TerminalToggleAction = 'collapse' | 'reveal' | 'create';

/** Fecha só se um terminal está à vista; painel aberto vazio ou com outra coisa conta como fechado. */
export function terminalToggleAction(state: BottomPanelState): TerminalToggleAction {
  if (state.expanded && state.currentId !== null && isBottomTerminalId(state.currentId)) {
    return 'collapse';
  }
  return state.terminalIds.length > 0 ? 'reveal' : 'create';
}
