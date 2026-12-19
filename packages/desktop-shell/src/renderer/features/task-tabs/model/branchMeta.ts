import { type TaskTabDto } from '@bento/core-domain';

/** Acima disto (origem + worktree) o bloco das branches começa recolhido. */
const LONG_META_CHARS = 48;

/** Ambiente da pasta mãe mostra os repositórios com a branch de origem; o resto, a branch como sempre. */
export function originOf(tab: TaskTabDto): string {
  if (tab.checkouts.length > 0) {
    return tab.checkouts.map((checkout) => `${checkout.repositoryPath}: ${checkout.baseBranch ?? 'HEAD'}`).join(' · ');
  }
  return tab.isRootTab ? 'raiz' : (tab.baseBranch ?? 'HEAD');
}

/** Várias worktrees na aba ou texto comprido: começa recolhido para não tomar a barra. */
export function startsCollapsed(tab: TaskTabDto): boolean {
  const length = originOf(tab).length + (tab.branchName?.length ?? 0);
  return tab.checkouts.length > 1 || length > LONG_META_CHARS;
}
