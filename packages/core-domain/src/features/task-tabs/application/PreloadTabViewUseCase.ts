import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export interface PreloadTabViewInput {
  readonly projectId: string;
  /** Aba que a barra lembra como ativa neste projeto (vence se ainda for do projeto). */
  readonly preferredTabId?: string | undefined;
  /** A pessoa apontou esta aba: se ela não existe mais, nenhuma outra entra no lugar. */
  readonly exact?: boolean | undefined;
  /** View já viva (quente ou pré-carregada): nada a preparar. */
  readonly isWarm: (tabId: string) => boolean;
}

/** A mesma escolha da abertura do projeto: a lembrada, senão a ativa gravada, senão a primeira. */
function tabOpenedFirst(tabs: ReadonlyArray<TaskTab>, preferredTabId: string | undefined): TaskTab | null {
  const ordered = [...tabs].sort((left, right) => left.index - right.index);
  return (
    ordered.find((tab) => tab.id === preferredTabId) ??
    ordered.find((tab) => tab.status === 'active') ??
    ordered[0] ??
    null
  );
}

/**
 * Pré-carga da view antes do clique (tela de Workspaces): escolhe a aba que abriria primeiro e deixa a
 * sessão tmux dela de pé (o terminal do Theia se anexa a ela ao carregar). Não muda a aba ativa nem o
 * LRU; não supõe uma pasta por aba (a view é da aba, pelo id).
 */
export class PreloadTabViewUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly terminalGateway: TerminalSessionGateway
  ) {}

  public async execute(input: PreloadTabViewInput): Promise<TaskTabDto | null> {
    const tab = tabOpenedFirst(await this.repository.findByProject(input.projectId), input.preferredTabId);
    if (!tab || input.isWarm(tab.id) || (input.exact && tab.id !== input.preferredTabId)) {
      return null;
    }
    await this.terminalGateway.ensureSession({
      sessionName: tab.tmuxSessionName,
      workingDirectory: tab.workspaceDirectory,
      tabIndex: tab.index,
      portOffset: tab.portOffset
    });
    return toTaskTabDto(tab);
  }
}
