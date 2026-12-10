import { type TaskTab } from './TaskTab';

export interface TaskTabRepository {
  findAll(): Promise<ReadonlyArray<TaskTab>>;
  findByProject(projectId: string): Promise<ReadonlyArray<TaskTab>>;
  findById(tabId: string): Promise<TaskTab | null>;
  save(tab: TaskTab): Promise<void>;
  saveMany(tabs: ReadonlyArray<TaskTab>): Promise<void>;
  delete(tabId: string): Promise<void>;
}
