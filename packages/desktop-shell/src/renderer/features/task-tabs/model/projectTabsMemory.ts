import { type TaskTabDto } from '@bento/core-domain';

export interface ProjectTabsSnapshot {
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly activeTabId: string | null;
}

/**
 * Últimas abas vistas de cada projeto, fora do React: a página da IDE desmonta ao trocar de
 * workspace, mas as abas, o tmux e as views quentes continuam vivos. Na volta a barra aparece na
 * hora com isto e o main confirma em segundo plano, sem a tela "Iniciando sessão".
 */
const snapshots = new Map<string, ProjectTabsSnapshot>();

/** Guarda pelo projeto das próprias abas: na troca de projeto o estado antigo não vai para o novo. */
export function rememberProjectTabs(tabs: ReadonlyArray<TaskTabDto>, activeTabId: string | null): void {
  const projectId = tabs[0]?.projectId;
  if (projectId && tabs.every((tab) => tab.projectId === projectId)) {
    snapshots.set(projectId, { tabs, activeTabId });
  }
}

export function recallProjectTabs(projectId: string): ProjectTabsSnapshot | null {
  return snapshots.get(projectId) ?? null;
}

export function forgetProjectTabs(projectId: string): void {
  snapshots.delete(projectId);
}
