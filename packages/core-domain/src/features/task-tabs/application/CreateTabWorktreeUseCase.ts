import { worktreeRequestFor, type WorktreeWish } from '../domain/TabHandoff';
import { type CreatedWorktrees, type TabProject, type TabProjectLocator, type TabWorktreeGateway } from '../domain/TabWorktreeGateway';
import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export interface CreateTabWorktreeOutput {
  readonly tab: TaskTabDto;
  readonly created: CreatedWorktrees;
}

/** Aba e projeto dela; sem um deles, o pedido falha. */
export async function tabWithProject(
  repository: TaskTabRepository,
  projects: TabProjectLocator,
  tabId: string
): Promise<{ readonly tab: TaskTab; readonly project: TabProject }> {
  const tab = await repository.findById(tabId);
  const project = tab ? await projects.locate(tab.workspaceId, tab.projectId) : null;
  if (!tab || !project) {
    throw new Error('Aba ou projeto não encontrado.');
  }
  return { tab, project };
}

/**
 * `create_worktree`: cria as worktrees no projeto da aba (já com links e `.env`) e as grava na aba
 * que pediu, que passa a mostrá-las na barra, em Modificados e em Recursos. A conversa continua.
 * Falha ao gravar, ou aba fechada enquanto a worktree era criada, desfaz a criação.
 */
export class CreateTabWorktreeUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly worktrees: TabWorktreeGateway,
    private readonly projects: TabProjectLocator
  ) {}

  public async execute(tabId: string, wish: WorktreeWish): Promise<CreateTabWorktreeOutput> {
    const { tab, project } = await tabWithProject(this.repository, this.projects, tabId);
    const created = await this.worktrees.create(worktreeRequestFor(tab, project, wish));
    try {
      return { tab: toTaskTabDto(await this.record(tabId, created)), created };
    } catch (error) {
      await this.worktrees.discard(created).catch(() => undefined);
      throw error;
    }
  }

  private async record(tabId: string, created: CreatedWorktrees): Promise<TaskTab> {
    const tab = await this.repository.update((tabs) => {
      const current = tabs.find((item) => item.id === tabId);
      current?.addCheckouts(created.checkouts);
      return current;
    });
    if (!tab) {
      throw new Error('A aba foi fechada enquanto a worktree era criada.');
    }
    return tab;
  }
}
