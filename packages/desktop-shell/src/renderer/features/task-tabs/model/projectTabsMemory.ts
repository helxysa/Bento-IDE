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
/** Último projeto aberto, entre aberturas do app: a tela de Workspaces pré-carrega a aba dele. */
const LAST_PROJECT_KEY = 'bento:last-project';

/** Guarda pelo projeto das próprias abas: na troca de projeto o estado antigo não vai para o novo. */
export function rememberProjectTabs(tabs: ReadonlyArray<TaskTabDto>, activeTabId: string | null): void {
  const projectId = tabs[0]?.projectId;
  if (projectId && tabs.every((tab) => tab.projectId === projectId)) {
    snapshots.set(projectId, { tabs, activeTabId });
    // O pedido vale até a aba pedida ficar ativa.
    if (requested.get(projectId) === activeTabId) {
      requested.delete(projectId);
    }
    try {
      window.localStorage.setItem(LAST_PROJECT_KEY, projectId);
    } catch {
      // sem storage: a pré-carga da abertura só fica sem pista
    }
  }
}

export function lastOpenedProjectId(): string | null {
  try {
    return window.localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function recallProjectTabs(projectId: string): ProjectTabsSnapshot | null {
  return snapshots.get(projectId) ?? null;
}

/** Aba pedida de fora (lateral): vence a última vista, mesmo em projeto ainda não visitado. */
const requested = new Map<string, string>();

export function preferTab(projectId: string, tabId: string): void {
  requested.set(projectId, tabId);
}

/** A lista chegou sem a aba pedida (fechada no meio do caminho): o pedido não fica para sempre. */
export function dropMissingRequest(projectId: string, tabs: ReadonlyArray<TaskTabDto>): void {
  const tabId = requested.get(projectId);
  if (tabId && !tabs.some((tab) => tab.id === tabId)) {
    requested.delete(projectId);
  }
}

export function preferredTabOf(projectId: string): string | null {
  return requested.get(projectId) ?? null;
}

export function forgetProjectTabs(projectId: string): void {
  snapshots.delete(projectId);
}
