/** Sessão tmux onde roda o Claude Code da aba (a sessão-base é o terminal comum). */
export const CLAUDE_SESSION_SUFFIX = '_claude';

/** Sessões dos terminais que espelham comandos do Claude: `<aba>_cmd<n>`. */
const COMMAND_SESSION_PATTERN = /_cmd\d{1,6}$/;

export function claudeSessionName(tabSessionName: string): string {
  return `${tabSessionName}${CLAUDE_SESSION_SUFFIX}`;
}

/** Sessão do terminal que espelha o comando `n` do Claude da aba. */
export function commandSessionName(tabSessionName: string, n: number): string {
  return `${tabSessionName}_cmd${n}`;
}

/** Diz se `name` é um terminal de comando da aba. */
export function isCommandSessionOf(tabSessionName: string, name: string): boolean {
  return name.startsWith(`${tabSessionName}_cmd`) && COMMAND_SESSION_PATTERN.test(name) && baseSessionName(name) === tabSessionName;
}

/** Terminais de comando guardados por aba; acima disso os mais antigos fecham (a saída fica no histórico). */
export const COMMAND_SESSION_LIMIT = 10;

function commandNumber(name: string): number {
  return Number(/_cmd(\d+)$/.exec(name)?.[1] ?? 0);
}

/**
 * Terminais de comando da aba que passam do limite: primeiro os que já terminaram, do mais antigo;
 * só então os que ainda acompanham um comando.
 */
export function commandSessionsOverLimit(
  tabSessionName: string,
  names: ReadonlyArray<string>,
  running: ReadonlySet<string>,
  limit = COMMAND_SESSION_LIMIT
): string[] {
  const own = names.filter((name) => isCommandSessionOf(tabSessionName, name)).sort((a, b) => commandNumber(a) - commandNumber(b));
  const excess = own.length - limit;
  if (excess <= 0) {
    return [];
  }
  return [...own.filter((name) => !running.has(name)), ...own.filter((name) => running.has(name))].slice(0, excess);
}

/** Sessões fixas da aba (terminal comum e Claude); os terminais de comando vêm de `isCommandSessionOf`. */
export function sessionsOfTab(tabSessionName: string): ReadonlyArray<string> {
  return [tabSessionName, claudeSessionName(tabSessionName)];
}

/** Sessão-base de qualquer sessão do Bento (`bento_x_claude` e `bento_x_cmd3` -> `bento_x`). */
export function baseSessionName(sessionName: string): string {
  if (sessionName.endsWith(CLAUDE_SESSION_SUFFIX)) {
    return sessionName.slice(0, -CLAUDE_SESSION_SUFFIX.length);
  }
  return sessionName.replace(COMMAND_SESSION_PATTERN, '');
}
