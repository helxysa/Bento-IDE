/**
 * Estado da lateral de Workspaces, fora do React (a página da IDE desmonta ao voltar para a primeira
 * página) e guardado no localStorage: aberta ou encolhida, workspaces expandidos e o último projeto
 * usado em cada um (R89).
 */
import { type AgentWorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../types';

const OPEN_KEY = 'bento.sidebar.open';
const EXPANDED_KEY = 'bento.sidebar.expanded';
const LAST_PROJECT_KEY = 'bento.sidebar.lastProject';
/** Abaixo disto o editor e o CLI ficariam espremidos: a lateral se encolhe sozinha. */
export const NARROW_WINDOW_PX = 1100;

/** Vale só na memória quando não há localStorage. */
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return memory.get(key) ?? globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Sem localStorage: fica só na memória.
  }
}

function readRecord<T>(key: string): Readonly<Record<string, T>> {
  try {
    const parsed: unknown = JSON.parse(read(key) ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

export const sidebarOpen = (): boolean => read(OPEN_KEY) !== 'false';
export const setSidebarOpen = (open: boolean): void => write(OPEN_KEY, String(open));

export const isExpanded = (workspaceId: string): boolean => readRecord<boolean>(EXPANDED_KEY)[workspaceId] === true;
export const setExpanded = (workspaceId: string, expanded: boolean): void =>
  write(EXPANDED_KEY, JSON.stringify({ ...readRecord<boolean>(EXPANDED_KEY), [workspaceId]: expanded }));

export const lastProjectOf = (workspaceId: string): string | null => readRecord<string>(LAST_PROJECT_KEY)[workspaceId] ?? null;
export const rememberProject = (workspaceId: string, projectId: string): void =>
  write(LAST_PROJECT_KEY, JSON.stringify({ ...readRecord<string>(LAST_PROJECT_KEY), [workspaceId]: projectId }));

/** Projeto que abre ao entrar no workspace: o último usado nele, se ainda existe. */
export function projectToEnter(workspace: Pick<AgentWorkspaceDto, 'workspaceId' | 'projects'>): string | null {
  const last = lastProjectOf(workspace.workspaceId);
  return workspace.projects.some((project) => project.projectId === last) ? last : null;
}

/** Em janela estreita vale o que o botão abriu agora (não é gravado); na larga, a escolha guardada. */
export function sidebarShown(userOpen: boolean, windowWidth: number, openedWhileNarrow: boolean): boolean {
  return windowWidth < NARROW_WINDOW_PX ? openedWhileNarrow : userOpen;
}

export const shouldPoll = (shown: boolean, documentHidden: boolean): boolean => shown && !documentHidden;

/** `null` = já está lá. Navegar pela lateral não liga nem desliga o CLI (R86). */
export function sidebarTarget(click: AgentTarget, current: { readonly workspaceId: string; readonly projectId: string }): AgentTarget | null {
  const sameWorkspace = click.workspaceId === current.workspaceId;
  const stays = !click.tabId && sameWorkspace && (click.projectId === null || click.projectId === current.projectId);
  return stays ? null : { ...click, showCli: false };
}

/** Numera os pedidos: só a resposta do mais novo vale. */
export function latestOnly(): () => () => boolean {
  let turn = 0;
  return () => {
    const mine = ++turn;
    return () => mine === turn;
  };
}
