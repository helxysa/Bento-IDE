import { type TaskTabCheckout, type TaskTabDto } from '@bento/core-domain';

/** Acima disto (origem + worktree) o bloco das branches começa recolhido. */
const LONG_META_CHARS = 48;

/** Worktree do repositório único (`create_worktree`) não repete o nome do repositório. */
function checkoutText(checkout: TaskTabCheckout, withBranch: boolean): string {
  const origin = checkout.repositoryPath === '.' ? (checkout.baseBranch ?? 'HEAD') : `${checkout.repositoryPath}: ${checkout.baseBranch ?? 'HEAD'}`;
  return withBranch ? `${origin} → ${checkout.branchName}` : origin;
}

/**
 * Worktrees da aba (ambiente da pasta mãe ou criadas pelo `create_worktree`) com a branch de origem;
 * aba da pasta mãe sem worktree, os repositórios marcados; o resto, a branch como sempre.
 */
export function originOf(tab: TaskTabDto): string {
  if (tab.checkouts.length > 0) {
    // Branch interna `bento/...` do ambiente antigo não ajuda; a do `create_worktree` é a da tarefa.
    return tab.checkouts.map((checkout) => checkoutText(checkout, !checkout.branchName.startsWith('bento/'))).join(' · ');
  }
  const scope = tab.repositories ?? [];
  if (scope.length > 0) {
    return scope.map((item) => `${item.repositoryPath}: ${item.baseBranch ?? 'atual'}`).join(' · ');
  }
  return tab.isRootTab ? 'raiz' : (tab.baseBranch ?? 'HEAD');
}

/** Várias worktrees na aba ou texto comprido: começa recolhido para não tomar a barra. */
export function startsCollapsed(tab: TaskTabDto): boolean {
  const length = originOf(tab).length + (tab.branchName?.length ?? 0);
  return tab.checkouts.length > 1 || length > LONG_META_CHARS;
}
