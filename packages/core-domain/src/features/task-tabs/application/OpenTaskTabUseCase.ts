import { baseName, err, type IdGenerator, ok, type Result } from '../../../shared';
import { type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { type EnvironmentRepositoryChoice } from '../domain/EnvironmentGateway';
import { type PreparedTabFolder } from '../domain/TabHandoff';
import { type TabWorktreeGateway } from '../domain/TabWorktreeGateway';
import { TaskTab } from '../domain/TaskTab';
import { type InvalidTaskTabTitleError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type ExistingWorktreeFinder } from '../domain/WorktreeGateway';
import {
  bringToFront,
  slugifyIdentifier,
  type TabActivationResult,
  type TaskTabDto,
  toTaskTabDto
} from './TaskTabDto';

export interface OpenTaskTabInput {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly projectName: string;
  readonly projectRootPath: string;
  readonly title?: string;
  /** Branch de origem das worktrees que a aba criar (`create_worktree`); a aba abre na pasta do projeto. */
  readonly baseBranch?: string;
  readonly sharedPaths?: ReadonlyArray<string>;
  /** Pasta mãe: repositórios marcados (escopo da aba), cada um com a branch de origem das worktrees. */
  readonly repositories?: ReadonlyArray<EnvironmentRepositoryChoice>;
  /** Abre a aba numa worktree que já existe (sem criar outra); fechar a aba não a apaga. */
  readonly existingWorktreeDirectory?: string;
}

type NewTabInput = Omit<OpenTaskTabInput, 'title'> & { readonly title?: string | undefined };

export interface OpenTaskTabGateways {
  readonly terminal: TerminalSessionGateway;
  readonly existingWorktrees?: ExistingWorktreeFinder;
  /** Configuração do projeto (links, `.env`) na worktree adotada. */
  readonly worktreeSetup?: Pick<TabWorktreeGateway, 'setup'>;
}

/**
 * Abre uma aba. O "+" nunca cria worktree: a aba nasce na pasta do projeto (repositório único ou
 * pasta mãe) e várias abas podem dividir a mesma pasta. Worktree só pelo MCP (`create_worktree`).
 */
export class OpenTaskTabUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly gateways: OpenTaskTabGateways,
    private readonly lruPolicy: LruViewSlotPolicy,
    private readonly idGenerator: IdGenerator
  ) {}

  public async execute(
    input: OpenTaskTabInput
  ): Promise<Result<TabActivationResult, InvalidTaskTabTitleError>> {
    const adopted = await this.adoptedWorktree(input);
    const created = await this.register({ ...input, title: input.title ?? adopted?.title }, adopted?.folder ?? projectFolder(input));
    if (!created.ok) {
      return err(created.error);
    }
    const { tabs, lru } = await bringToFront(this.repository, this.lruPolicy, created.value);
    const activeTab = tabs.find((tab) => tab.id === created.value.id) ?? created.value;

    return ok({
      activeTab: toTaskTabDto(activeTab),
      tabs: tabs.map(toTaskTabDto),
      lru
    });
  }

  /** Aba em segundo plano (`open_tab`): a ativa continua a mesma e a nova fica hibernada até a pessoa entrar. */
  public async openInBackground(input: OpenTaskTabInput, folder: PreparedTabFolder): Promise<TaskTabDto> {
    const created = await this.register(input, folder);
    if (!created.ok) {
      throw created.error;
    }
    return toTaskTabDto(created.value);
  }

  /** Entra na lista (hibernada) antes de o terminal subir: abas abertas juntas nunca dividem número nem portas. */
  private async register(input: NewTabInput, folder: PreparedTabFolder): Promise<Result<TaskTab, InvalidTaskTabTitleError>> {
    const created = await this.repository.update((tabs) => {
      const result = this.createTab(input, tabs.filter((tab) => tab.projectId === input.projectId), folder);
      if (result.ok) {
        result.value.markHibernated();
        tabs.push(result.value);
      }
      return result;
    });
    if (created.ok) {
      await this.startTerminal(created.value).catch(async (error: unknown) => {
        await this.repository.delete(created.value.id);
        throw error;
      });
    }
    return created;
  }

  private createTab(
    input: NewTabInput,
    existingTabs: ReadonlyArray<TaskTab>,
    folder: PreparedTabFolder
  ): Result<TaskTab, InvalidTaskTabTitleError> {
    const nextIndex = existingTabs.length === 0 ? 1 : Math.max(...existingTabs.map((tab) => tab.index)) + 1;
    const titleResult = TaskTabTitle.create(input.title ?? `Aba ${nextIndex}`);
    if (!titleResult.ok) {
      return err(titleResult.error);
    }
    const tabId = this.idGenerator.next();
    const projectSlug = slugifyIdentifier(input.projectName);
    return ok(
      TaskTab.create({
        id: tabId,
        workspaceId: input.workspaceId,
        projectId: input.projectId,
        title: titleResult.value,
        index: nextIndex,
        ...folder,
        tmuxSessionName: `bento_${projectSlug}_${nextIndex}_${tabId.slice(0, 4)}`,
        portOffset: (nextIndex - 1) * 20
      })
    );
  }

  private async startTerminal(tab: TaskTab): Promise<void> {
    await this.gateways.terminal.ensureSession({
      sessionName: tab.tmuxSessionName,
      workingDirectory: tab.workspaceDirectory,
      tabIndex: tab.index,
      portOffset: tab.portOffset
    });
  }

  /** Worktree existente pedida: precisa ser do projeto; recebe a configuração do projeto. Várias abas podem usá-la. */
  private async adoptedWorktree(input: OpenTaskTabInput): Promise<{ readonly title: string; readonly folder: PreparedTabFolder } | null> {
    if (input.existingWorktreeDirectory === undefined) {
      return null;
    }
    const found = await this.gateways.existingWorktrees?.find(input.projectRootPath, input.existingWorktreeDirectory);
    if (!found) {
      throw new Error('Essa pasta não é uma worktree deste projeto.');
    }
    await this.gateways.worktreeSetup?.setup(input.projectRootPath, found.directory, input.sharedPaths ?? []).catch(() => undefined);
    const folder = { workspaceDirectory: found.directory, branchName: found.branchName, baseBranch: null, isRootTab: false, keepsWorktree: true, checkouts: [], repositories: [] };
    return { title: (found.branchName ?? baseName(found.directory)).slice(0, 40), folder };
  }
}

/** Pasta do projeto: a branch escolhida e os repositórios marcados ficam gravados para o `create_worktree`. */
function projectFolder(input: OpenTaskTabInput): PreparedTabFolder {
  return {
    workspaceDirectory: input.projectRootPath,
    branchName: null,
    baseBranch: input.baseBranch ?? null,
    isRootTab: true,
    keepsWorktree: false,
    checkouts: [],
    repositories: (input.repositories ?? []).map((choice) => ({ repositoryPath: choice.repositoryPath, baseBranch: choice.baseBranch ?? null }))
  };
}
