import { type TaskTab } from './TaskTab';

export interface TaskTabRepository {
  findAll(): Promise<ReadonlyArray<TaskTab>>;
  findByProject(projectId: string): Promise<ReadonlyArray<TaskTab>>;
  findById(tabId: string): Promise<TaskTab | null>;
  /**
   * Único jeito de gravar: `change` recebe as abas como estão agora, muda a lista (ou as abas dela) e nenhuma
   * outra gravação entra no meio. Aba lida antes de uma espera não serve: ela pode ter mudado ou fechado.
   */
  update<T>(change: (tabs: TaskTab[]) => T): Promise<T>;
  delete(tabId: string): Promise<void>;
}
