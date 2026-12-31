import { pathKey } from '../../../shared';
import { type TaskTab } from './TaskTab';

/** O que a aba apaga ao fechar, menos as pastas que outra aba usa (várias abas na mesma worktree). */
export function removableDirectoriesOf(tab: TaskTab, tabs: ReadonlyArray<TaskTab>): ReadonlyArray<string> {
  const others = tabs.filter((other) => other.id !== tab.id);
  const used = new Set(others.flatMap((other) => [other.workspaceDirectory, ...other.checkouts.map((checkout) => checkout.directory)]).map(pathKey));
  return tab.removableDirectories.filter((directory) => !used.has(pathKey(directory)));
}
