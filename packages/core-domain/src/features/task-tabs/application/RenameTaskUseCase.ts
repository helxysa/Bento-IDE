import { err, ok, type Result } from '../../../shared';
import { type BranchRenameGateway, ownTaskBranches, type TaskBranch, taskBranchName } from '../domain/TaskRename';
import { type TaskTab } from '../domain/TaskTab';
import { type InvalidTaskTabTitleError, TaskTabNotFoundError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { isValidBranchName } from '../domain/TabWorktreeGateway';
import { type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export interface RenameTaskInput {
  readonly tabId: string;
  readonly title: string;
}

interface Renamed {
  readonly branch: TaskBranch;
  readonly to: string;
}

/**
 * "Renomear tarefa": o nome da aba e a branch dela em todos os repositórios (`git branch -m`), juntos.
 * Tudo ou nada: um repositório que falha desfaz os que já trocaram. A pasta nunca muda (o Claude
 * retoma pela pasta); outra aba do projeto na mesma worktree passa a mostrar o nome novo.
 */
export class RenameTaskUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly branches: BranchRenameGateway
  ) {}

  public async execute(input: RenameTaskInput): Promise<Result<TaskTabDto, TaskTabNotFoundError | InvalidTaskTabTitleError>> {
    const tab = await this.repository.findById(input.tabId);
    if (!tab) {
      return err(new TaskTabNotFoundError(input.tabId));
    }
    const title = TaskTabTitle.create(input.title);
    if (!title.ok) {
      return err(title.error);
    }
    const own = ownTaskBranches(tab);
    if (own.length === 0) {
      throw new Error('Esta aba não tem branch própria (worktree do create_worktree): use renomear a aba.');
    }
    const to = taskBranchName(title.value.value);
    if (!isValidBranchName(to)) {
      throw new Error(`"${title.value.value}" não vira um nome de branch válido.`);
    }
    const renamed = await this.renameAll(own.filter((branch) => branch.branchName !== to), to);
    try {
      return ok(toTaskTabDto(await this.saveWithSiblings(tab, title.value, renamed)));
    } catch (error) {
      await this.undo(renamed);
      throw error;
    }
  }

  /** Em sequência: o primeiro erro desfaz os anteriores e diz qual repositório falhou. */
  private async renameAll(targets: ReadonlyArray<TaskBranch>, to: string): Promise<ReadonlyArray<Renamed>> {
    const done: Renamed[] = [];
    for (const branch of targets) {
      try {
        await this.branches.rename(branch.directory, branch.branchName, to);
        done.push({ branch, to });
      } catch (error) {
        await this.undo(done);
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`${branch.repositoryPath === '.' ? 'Repositório' : branch.repositoryPath}: ${reason} Nenhuma branch mudou.`);
      }
    }
    return done;
  }

  private async undo(renamed: ReadonlyArray<Renamed>): Promise<void> {
    for (const item of [...renamed].reverse()) {
      await this.branches.rename(item.branch.directory, item.to, item.branch.branchName).catch(() => undefined);
    }
  }

  /** A aba e as outras do projeto que estão na mesma worktree (aberta pelo `open_tab`). */
  private async saveWithSiblings(target: TaskTab, title: TaskTabTitle, renamed: ReadonlyArray<Renamed>): Promise<TaskTab> {
    const saved = await this.repository.update((tabs) => {
      for (const item of renamed) {
        tabs.filter((tab) => tab.projectId === target.projectId).forEach((tab) => tab.retargetBranch(item.branch.directory, item.branch.branchName, item.to));
      }
      const tab = tabs.find((item) => item.id === target.id);
      tab?.rename(title);
      return tab;
    });
    if (!saved) {
      throw new Error('A aba foi fechada enquanto a branch era renomeada.');
    }
    return saved;
  }
}
