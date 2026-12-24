import { type TaskTabCheckout } from './TaskTab';
import { isValidBranchName, worktreeFolderName } from './TabWorktreeGateway';

/** Branch da aba num repositório: a pasta da worktree e o nome atual. */
export interface TaskBranch {
  readonly repositoryPath: string;
  readonly directory: string;
  readonly branchName: string;
}

/** O que basta da aba (entidade ou DTO) para saber quais branches são dela. */
export interface TaskBranchOwner {
  readonly workspaceDirectory: string;
  readonly branchName: string | null;
  readonly isRootTab: boolean;
  readonly keepsWorktree?: boolean | undefined;
  readonly checkouts: ReadonlyArray<TaskTabCheckout>;
}

/** Troca o nome de uma branch na worktree dela (`git branch -m`). */
export interface BranchRenameGateway {
  rename(directory: string, from: string, to: string): Promise<void>;
}

/**
 * Branches que a aba criou: as worktrees dela (`create_worktree`, ambiente da pasta mãe) e, na aba antiga
 * de worktree própria, a da pasta da aba. A pasta do projeto e a worktree adotada (`keepsWorktree`) não
 * são da aba: renomear a tarefa nunca mexe nelas.
 */
export function ownTaskBranches(tab: TaskBranchOwner): ReadonlyArray<TaskBranch> {
  if (tab.checkouts.length > 0) {
    return tab.checkouts.map(({ repositoryPath, directory, branchName }) => ({ repositoryPath, directory, branchName }));
  }
  if (tab.isRootTab || tab.keepsWorktree === true || tab.branchName === null) {
    return [];
  }
  return [{ repositoryPath: '.', directory: tab.workspaceDirectory, branchName: tab.branchName }];
}

/** Nome da tarefa vira a branch: já válido fica como está; senão, minúsculas com hífen (`Ajuste login` → `ajuste-login`). */
export function taskBranchName(title: string): string {
  const trimmed = title.trim();
  return isValidBranchName(trimmed) ? trimmed : worktreeFolderName(trimmed);
}
