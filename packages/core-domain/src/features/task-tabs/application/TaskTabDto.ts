import { type LruTouchDecision, type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { type TaskTab, type TaskTabSnapshot } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';

export type TaskTabDto = TaskTabSnapshot;

export interface TabActivationResult {
  readonly activeTab: TaskTabDto;
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly lru: LruTouchDecision;
}

export function toTaskTabDto(tab: TaskTab): TaskTabDto {
  return tab.toSnapshot();
}

export function slugifyIdentifier(raw: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? slug.slice(0, 24) : 'tab';
}

/** Põe a aba na frente e grava o estado (ativa, quente, hibernada) das abas do projeto dela. */
export async function bringToFront(
  repository: TaskTabRepository,
  lruPolicy: LruViewSlotPolicy,
  target: TaskTab
): Promise<{ readonly tabs: ReadonlyArray<TaskTab>; readonly lru: LruTouchDecision }> {
  const lru = lruPolicy.touch(target.id, target.workspaceId);
  const tabs = await repository.update((all) => {
    const siblings = all.filter((tab) => tab.projectId === target.projectId);
    applyLruStatuses(siblings, lru);
    return siblings;
  });
  return { tabs, lru };
}

function applyLruStatuses(
  tabs: ReadonlyArray<TaskTab>,
  decision: LruTouchDecision
): void {
  const mountedSet = new Set(decision.mountedTabIds);
  for (const tab of tabs) {
    if (tab.id === decision.activeTabId) {
      tab.markActive();
      continue;
    }
    if (mountedSet.has(tab.id)) {
      tab.markBackground();
      continue;
    }
    tab.markHibernated();
  }
}
