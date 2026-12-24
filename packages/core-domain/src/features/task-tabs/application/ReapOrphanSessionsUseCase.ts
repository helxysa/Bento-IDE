import { baseSessionName, commandSessionsOverLimit } from '../domain/TabSessions';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';

/**
 * Sessões `bento_*` cujas abas não existem mais (aba fechada à força, versão antiga que não
 * encerrava `<aba>_claude`) e terminais de comando além do limite por aba (versão antiga guardava
 * todos, cada um com um shell vivo). Rodado na abertura do Bento.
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
    const names = await this.terminal.listSessions();
    const orphans = [
      ...names.filter((name) => name.startsWith('bento_') && !owned.has(baseSessionName(name))),
      // Na abertura nenhum terminal acompanha comando: os mais antigos saem.
      ...[...owned].flatMap((tab) => commandSessionsOverLimit(tab, names, new Set()))
    ];
    if (orphans.length === 0) {
      return orphans;
    }
    // Uma a uma eram 3 chamadas de tmux e um ps por sessão: 777 órfãs levavam 32 s travando o tmux.
    if (this.terminal.killSessions) {
      await this.terminal.killSessions(orphans);
      return orphans;
    }
    for (const name of orphans) {
      await this.terminal.killSession(name);
    }
    return orphans;
  }
}
