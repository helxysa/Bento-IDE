import {
  handoffPrompt,
  type PreparedTabFolder,
  sameFolderAs,
  sourceWorktreeFolder,
  worktreeRequestFor,
  type WorktreeWish
} from '../domain/TabHandoff';
import { type CreatedWorktrees, type TabProject, type TabProjectLocator, type TabWorktreeGateway } from '../domain/TabWorktreeGateway';
import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { tabWithProject } from './CreateTabWorktreeUseCase';
import { type OpenTaskTabUseCase } from './OpenTaskTabUseCase';
import { type TaskTabDto } from './TaskTabDto';

/** `same`: pasta da aba de origem; `worktree`: uma worktree gravada nela; `new_worktree`: cria uma para a aba nova. */
export type OpenTabFolderChoice =
  | { readonly kind: 'same' }
  | { readonly kind: 'worktree'; readonly directory: string }
  | { readonly kind: 'new_worktree'; readonly wish: WorktreeWish };

export interface OpenTabFromSessionInput {
  readonly sourceTabId: string;
  readonly title: string;
  readonly prompt: string;
  readonly folder: OpenTabFolderChoice;
}

export interface OpenTabFromSessionOutput {
  readonly tab: TaskTabDto;
  /** Pedido inicial do Claude da aba nova, com o cabeçalho de origem; usado uma vez. */
  readonly prompt: string;
  readonly created: CreatedWorktrees | null;
}

export interface OpenTabFromSessionDeps {
  readonly repository: TaskTabRepository;
  readonly openTab: Pick<OpenTaskTabUseCase, 'openInBackground'>;
  readonly worktrees: TabWorktreeGateway;
  readonly projects: TabProjectLocator;
  /** Pastas que o Bento liga em toda worktree sem a pessoa escolher (`.claude/skills`...). */
  readonly automaticSharedPaths: ReadonlyArray<string>;
}

/**
 * `open_tab`: aba nova no mesmo projeto da aba de origem, em segundo plano (a ativa não muda). A pasta
 * fica pronta antes (com `new_worktree`, a worktree já com a configuração do projeto); falha ao abrir
 * desfaz a worktree criada. Quem chama sobe o Claude da aba nova com o pedido.
 */
export class OpenTabFromSessionUseCase {
  public constructor(private readonly deps: OpenTabFromSessionDeps) {}

  public async execute(input: OpenTabFromSessionInput): Promise<OpenTabFromSessionOutput> {
    const { tab: source, project } = await tabWithProject(this.deps.repository, this.deps.projects, input.sourceTabId);
    if (input.prompt.trim().length === 0) {
      throw new Error('Diga o que o Claude da aba nova deve fazer (prompt).');
    }
    const { folder, created } = await this.prepare(source, project, input.folder);
    const request = { workspaceId: source.workspaceId, projectId: source.projectId, projectName: project.name, projectRootPath: project.rootPath, title: input.title };
    try {
      const tab = await this.deps.openTab.openInBackground(request, folder);
      const sharedPaths = [...this.deps.automaticSharedPaths, ...project.sharedPaths];
      return { tab, prompt: handoffPrompt(source, input.prompt, sharedPaths), created };
    } catch (error) {
      if (created) {
        await this.deps.worktrees.discard(created).catch(() => undefined);
      }
      throw error;
    }
  }

  private async prepare(
    source: TaskTab,
    project: TabProject,
    choice: OpenTabFolderChoice
  ): Promise<{ readonly folder: PreparedTabFolder; readonly created: CreatedWorktrees | null }> {
    if (choice.kind === 'same') {
      return { folder: sameFolderAs(source), created: null };
    }
    if (choice.kind === 'worktree') {
      const folder = sourceWorktreeFolder(source, project, choice.directory);
      await this.deps.worktrees.setup(project.rootPath, folder.workspaceDirectory, project.sharedPaths).catch(() => undefined);
      return { folder, created: null };
    }
    const created = await this.deps.worktrees.create(worktreeRequestFor(source, project, choice.wish));
    const folder = {
      workspaceDirectory: created.directory,
      branchName: null,
      baseBranch: null,
      isRootTab: false,
      keepsWorktree: false,
      checkouts: created.checkouts,
      repositories: source.repositories
    };
    return { folder, created };
  }
}
