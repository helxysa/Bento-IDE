import { type LruTouchDecision } from '../domain/LruViewSlotPolicy';
import { type TaskTab, type TaskTabSnapshot } from '../domain/TaskTab';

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

export function applyLruStatuses(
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
