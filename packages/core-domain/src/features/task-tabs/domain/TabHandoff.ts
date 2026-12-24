import { type TaskTab, type TaskTabCheckout, type TaskTabRepositoryScope } from './TaskTab';
import {
  type CreateWorktreesRequest,
  isValidBranchName,
  MAX_WORKTREES_PER_CALL,
  type TabProject
} from './TabWorktreeGateway';

/** Pasta já pronta para uma aba nova (o "+" usa a do projeto; o `open_tab` pode trazer outra). */
export interface PreparedTabFolder {
  readonly workspaceDirectory: string;
  readonly branchName: string | null;
  readonly baseBranch: string | null;
  readonly isRootTab: boolean;
  /** Worktree que já existia: fechar a aba não a apaga. */
  readonly keepsWorktree: boolean;
  readonly checkouts: ReadonlyArray<TaskTabCheckout>;
  readonly repositories: ReadonlyArray<TaskTabRepositoryScope>;
}

/** Pedido de worktree vindo do Claude (`create_worktree` ou `open_tab` com `new_worktree`). */
export interface WorktreeWish {
  readonly task: string;
  readonly branchName?: string | undefined;
  readonly baseBranch?: string | undefined;
  readonly repositories?: ReadonlyArray<string> | undefined;
}

/**
 * Completa o pedido com o que a aba e o projeto já sabem: a branch de origem é a pedida, senão a da
 * aba, senão a principal do projeto; na pasta mãe, os repositórios marcados na aba.
 */
export function worktreeRequestFor(tab: TaskTab, project: TabProject, wish: WorktreeWish): CreateWorktreesRequest {
  const branchName = (wish.branchName ?? wish.task).trim();
  if (!isValidBranchName(branchName)) {
    throw new Error(`Nome de branch inválido: "${branchName}". Use letras, números, ".", "_", "-" e "/".`);
  }
  const scope = new Map(tab.repositories.map((item) => [item.repositoryPath, item.baseBranch]));
  const paths = wish.repositories ?? tab.repositories.map((item) => item.repositoryPath);
  if (paths.length > MAX_WORKTREES_PER_CALL) {
    throw new Error(`No máximo ${MAX_WORKTREES_PER_CALL} repositórios por chamada.`);
  }
  const common = { projectRootPath: project.rootPath, task: wish.task, branchName, sharedPaths: project.sharedPaths };
  if (paths.length > 0) {
    const repositories = paths.map((repositoryPath) => {
      const base = wish.baseBranch ?? scope.get(repositoryPath) ?? null;
      return base ? { repositoryPath, baseBranch: base } : { repositoryPath };
    });
    return { ...common, repositories };
  }
  const base = wish.baseBranch ?? tab.baseBranch ?? project.mainBranches[0] ?? null;
  return base ? { ...common, baseBranch: base } : common;
}

/** A aba de origem na mesma pasta; numa worktree, a aba nova não a apaga ao fechar. */
export function sameFolderAs(source: TaskTab): PreparedTabFolder {
  return {
    workspaceDirectory: source.workspaceDirectory,
    branchName: source.branchName,
    baseBranch: source.baseBranch,
    isRootTab: source.isRootTab,
    keepsWorktree: !source.isRootTab,
    checkouts: [],
    repositories: source.repositories
  };
}

function trimSlash(directory: string): string {
  return directory.replace(/\/+$/, '');
}

/** Uma worktree já gravada na aba de origem (ou a pasta do ambiente que reúne as dela). */
export function sourceWorktreeFolder(source: TaskTab, project: TabProject, directory: string): PreparedTabFolder {
  const wanted = trimSlash(directory);
  const exact = source.checkouts.find((checkout) => trimSlash(checkout.directory) === wanted);
  const environment =
    wanted.startsWith(`${trimSlash(project.rootPath)}/worktrees/`) &&
    source.checkouts.some((checkout) => checkout.directory.startsWith(`${wanted}/`));
  if (!exact && !environment) {
    const known = source.checkouts.map((checkout) => checkout.directory).join(', ') || 'nenhuma';
    throw new Error(`Essa pasta não é uma worktree da aba de origem. Worktrees dela: ${known}.`);
  }
  return {
    workspaceDirectory: wanted,
    branchName: exact?.branchName ?? null,
    baseBranch: exact?.baseBranch ?? null,
    isRootTab: false,
    keepsWorktree: true,
    checkouts: [],
    repositories: source.repositories
  };
}

/**
 * Cabeçalho curto do pedido da aba nova: de qual aba veio, as worktrees e branches dela e as pastas
 * que o Bento já liga em toda worktree (o Claude da aba nova não precisa refazer nada disso).
 */
export function handoffPrompt(source: TaskTab, prompt: string, sharedPaths: ReadonlyArray<string>): string {
  const worktrees = source.checkouts.map((checkout) => `${checkout.directory} (branch ${checkout.branchName}, de ${checkout.baseBranch ?? 'HEAD'})`);
  const lines = [
    `[Aba aberta pela aba "${source.title.value}" do Bento, que segue trabalhando na pasta ${source.workspaceDirectory}.]`,
    `Worktrees da aba de origem: ${worktrees.length > 0 ? worktrees.join('; ') : 'nenhuma'}.`,
    ...(sharedPaths.length > 0 ? [`Já ligados por symlink em toda worktree do Bento: ${sharedPaths.join(', ')}.`] : []),
    '',
    prompt.trim()
  ];
  return lines.join('\n');
}
