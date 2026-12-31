import { isInsideDirectory, relativeLabel } from '../../../shared/paths';
import { type TaskTab } from './TaskTab';

/** As skills e os comandos do projeto continuam à vista (vão para toda aba). */
const ALWAYS_VISIBLE = '.claude';

/**
 * Pastas que o explorador da aba mostra, relativas à pasta dela (R78): na pasta mãe, os repositórios
 * marcados no "+", as pastas compartilhadas e as worktrees da própria aba. `null` = mostra tudo
 * (repositório único, aba em worktree ou sem repositórios marcados).
 */
export function explorerScope(
  tab: Pick<TaskTab, 'isRootTab' | 'workspaceDirectory' | 'repositories' | 'checkouts'>,
  sharedPaths: ReadonlyArray<string>
): ReadonlyArray<string> | null {
  if (!tab.isRootTab || tab.repositories.length === 0) {
    return null;
  }
  const worktrees = tab.checkouts
    .filter((checkout) => isInsideDirectory(checkout.directory, tab.workspaceDirectory))
    .map((checkout) => relativeLabel(checkout.directory, tab.workspaceDirectory));
  const folders = [...tab.repositories.map((item) => item.repositoryPath), ...sharedPaths, ...worktrees, ALWAYS_VISIBLE];
  return Array.from(new Set(folders));
}
