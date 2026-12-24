import { commandSessionName, isCommandSessionOf, type TerminalSessionGateway } from '@bento/core-domain';

/**
 * Número do próximo terminal de comando de cada aba (`<aba>_cmd<n>`), um só para o espelho e para
 * "Rodar de novo": dois contadores dariam o mesmo nome, e o segundo cairia na sessão do primeiro.
 */
export class CommandNumbers {
  private readonly counters = new Map<string, number>();

  public constructor(private readonly terminals: Pick<TerminalSessionGateway, 'listSessions'>) {}

  /** Nome da próxima sessão; na primeira vez, continua do maior número que já existe no tmux. */
  public async nextSession(tabSessionName: string): Promise<string> {
    let last = this.counters.get(tabSessionName);
    if (last === undefined) {
      const listed = (await this.terminals.listSessions()).filter((name) => isCommandSessionOf(tabSessionName, name));
      last = Math.max(0, ...listed.map((name) => Number(/_cmd(\d+)$/.exec(name)?.[1] ?? 0)));
    }
    this.counters.set(tabSessionName, last + 1);
    return commandSessionName(tabSessionName, last + 1);
  }
}
