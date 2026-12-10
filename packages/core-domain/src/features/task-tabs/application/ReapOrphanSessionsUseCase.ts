import { baseSessionName } from '../domain/TabSessions';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';

/**
 * Sessões `bento_*` cujas abas não existem mais (aba fechada à força, versão antiga que não
 * encerrava `<aba>_claude`). Rodado na abertura do Bento.
 */
export class ReapOrphanSessionsUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly terminal: TerminalSessionGateway
  ) {}

  /** Encerra as órfãs (com a árvore de processos) e devolve os nomes encerrados. */
  public async execute(): Promise<ReadonlyArray<string>> {
    const tabs = await this.repository.findAll();
    const owned = new Set(tabs.map((tab) => tab.tmuxSessionName));
    const orphans = (await this.terminal.listSessions()).filter(
      (name) => name.startsWith('bento_') && !owned.has(baseSessionName(name))
    );
    for (const name of orphans) {
      await this.terminal.killSession(name);
    }
    return orphans;
  }
}
