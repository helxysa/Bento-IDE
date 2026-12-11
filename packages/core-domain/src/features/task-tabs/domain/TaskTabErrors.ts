import { DomainError } from '../../../shared';

export class InvalidTaskTabTitleError extends DomainError {
  public constructor(message: string) {
    super('INVALID_TASK_TAB_TITLE', message);
  }
}

export class TaskTabNotFoundError extends DomainError {
  public constructor(tabId: string) {
    super('TASK_TAB_NOT_FOUND', `Aba "${tabId}" não encontrada.`);
  }
}

export class DirtyWorktreeOnCloseError extends DomainError {
  public readonly tabId: string;
  public readonly workspaceDirectory: string;

  public constructor(tabId: string, workspaceDirectory: string) {
    super(
      'DIRTY_WORKTREE_ON_CLOSE',
      'Esta aba possui alterações não salvas/commitadas no worktree. Confirme para descartá-las e fechar a aba.'
    );
    this.tabId = tabId;
    this.workspaceDirectory = workspaceDirectory;
  }
}

/** Ambiente da pasta mãe com commits só na `bento/...`: fechar apagaria esses commits. */
export class UnsharedCommitsOnCloseError extends DomainError {
  public readonly tabId: string;

  public constructor(tabId: string, repositories: ReadonlyArray<string>) {
    super(
      'UNSHARED_COMMITS_ON_CLOSE',
      `Commits que não estão em outra branch: ${repositories.join(', ')}. Confirme para apagá-los e fechar a aba.`
    );
    this.tabId = tabId;
  }
}

/** Remover workspace/projeto fecharia abas com trabalho não commitado: nada é apagado. */
export class DirtyTabsBlockRemovalError extends DomainError {
  public constructor(tabTitles: ReadonlyArray<string>) {
    super(
      'DIRTY_TABS_BLOCK_REMOVAL',
      `Abas com alterações não commitadas: ${tabTitles.join(', ')}. Feche essas abas (o Bento pede confirmação antes de descartar) ou faça commit, e tente de novo.`
    );
  }
}
