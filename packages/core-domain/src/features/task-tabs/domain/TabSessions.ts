/** Sessão tmux onde roda o Claude Code da aba (a sessão-base é o terminal comum). */
export const CLAUDE_SESSION_SUFFIX = '_claude';

export function claudeSessionName(tabSessionName: string): string {
  return `${tabSessionName}${CLAUDE_SESSION_SUFFIX}`;
}

/** Todas as sessões tmux que pertencem à aba: fechar a aba encerra as duas. */
export function sessionsOfTab(tabSessionName: string): ReadonlyArray<string> {
  return [tabSessionName, claudeSessionName(tabSessionName)];
}

/** Sessão-base de qualquer sessão do Bento (`bento_x_claude` -> `bento_x`). */
export function baseSessionName(sessionName: string): string {
  return sessionName.endsWith(CLAUDE_SESSION_SUFFIX)
    ? sessionName.slice(0, -CLAUDE_SESSION_SUFFIX.length)
    : sessionName;
}
