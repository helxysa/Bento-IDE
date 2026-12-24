export interface ProvisionWorktreeRequest {
  readonly projectRootPath: string;
  readonly projectSlug: string;
  readonly tabSlug: string;
  readonly isRootTab: boolean;
  /** Branch principal de origem; ausente = HEAD (comportamento original). */
  readonly baseBranch?: string;
  /** Caminhos relativos da raiz a serem ligados por symlink na nova worktree. */
  readonly sharedPaths?: ReadonlyArray<string>;
  /** Pasta da worktree; ausente = área gerenciada do Bento (`<worktrees>/<projeto>/<aba>`). */
  readonly targetDirectory?: string;
  /** Branch nova com este nome (`create_worktree`); ausente = `bento/<aba>`. Já existindo, falha. */
  readonly branchName?: string;
}

export interface ProvisionWorktreeResult {
  readonly workspaceDirectory: string;
  readonly branchName: string | null;
  /** Branch efetivamente usada como origem (resolvida), se houver. */
  readonly baseBranch?: string | null;
}

export interface WorktreeGateway {
  provision(request: ProvisionWorktreeRequest): Promise<ProvisionWorktreeResult>;
  hasUncommittedChanges(workspaceDirectory: string): Promise<boolean>;
  remove(workspaceDirectory: string, branchName: string | null): Promise<void>;
  /** Remove das worktrees os links de pastas compartilhadas; retorna quantos links saíram. */
  unlinkSharedPaths(
    projectRootPath: string,
    workspaceDirectories: ReadonlyArray<string>,
    paths: ReadonlyArray<string>
  ): Promise<number>;
}

/** Worktree que já existe no projeto (aba aberta nela, sem criar outra). */
export interface ExistingWorktree {
  readonly directory: string;
  readonly branchName: string | null;
}

export interface ExistingWorktreeFinder {
  /** A worktree do projeto nessa pasta (nunca a raiz); null se não for uma. */
  find(projectRootPath: string, directory: string): Promise<ExistingWorktree | null>;
}
