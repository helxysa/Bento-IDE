import {
  TaskTab,
  type TaskTabRepository,
  type TaskTabSnapshot
} from '@bento/core-domain';
import {
  type TaskTabRegistryFile,
  taskTabRegistryFileSchema
} from './TaskTabRegistrySchema';
import { isFileNotFound } from '../../../shared/fsErrors';
import { MtimeCachedJsonFile } from '../../../shared/cachedJsonFile';

/** `tabs.json` em memória, relido só quando muda no disco (troca de aba e Central sem reler a cada chamada). */
export class JsonFileTaskTabRepository implements TaskTabRepository {
  private readonly file: MtimeCachedJsonFile<ReadonlyArray<TaskTabSnapshot>>;

  public constructor(private readonly filePath: string) {
    this.file = new MtimeCachedJsonFile(filePath, (raw) => taskTabRegistryFileSchema.parse(raw).tabs);
  }

  public async findAll(): Promise<ReadonlyArray<TaskTab>> {
    return (await this.readSnapshots()).map((snapshot) => this.rehydrateOrThrow(snapshot));
  }

  public async findByProject(projectId: string): Promise<ReadonlyArray<TaskTab>> {
    const snapshots = await this.readSnapshots();
    return snapshots
      .filter((snapshot) => snapshot.projectId === projectId)
      .map((snapshot) => this.rehydrateOrThrow(snapshot));
  }

  public async findById(tabId: string): Promise<TaskTab | null> {
    const snapshots = await this.readSnapshots();
    const found = snapshots.find((snapshot) => snapshot.id === tabId);
    return found ? this.rehydrateOrThrow(found) : null;
  }

  public async save(tab: TaskTab): Promise<void> {
    await this.saveMany([tab]);
  }

  public async saveMany(tabs: ReadonlyArray<TaskTab>): Promise<void> {
    const existing = await this.readSnapshots();
    const byId = new Map<string, TaskTabSnapshot>(
      existing.map((item) => [item.id, item])
    );

    for (const tab of tabs) {
      byId.set(tab.id, tab.toSnapshot());
    }

    await this.writeAtomically({ version: 1, tabs: Array.from(byId.values()) });
  }

  public async delete(tabId: string): Promise<void> {
    const existing = await this.readSnapshots();
    const nextTabs = existing.filter((item) => item.id !== tabId);
    await this.writeAtomically({ version: 1, tabs: nextTabs });
  }

  private async readSnapshots(): Promise<ReadonlyArray<TaskTabSnapshot>> {
    try {
      return await this.file.read();
    } catch (error: unknown) {
      if (isFileNotFound(error)) {
        return [];
      }
      throw new Error(
        `Falha ao ler tabs.json em "${this.filePath}": ${
          error instanceof Error ? error.message : 'formato inválido'
        }`
      );
    }
  }

  private rehydrateOrThrow(snapshot: TaskTabSnapshot): TaskTab {
    const result = TaskTab.rehydrate(snapshot);
    if (!result.ok) {
      throw result.error;
    }
    return result.value;
  }

  private writeAtomically(payload: TaskTabRegistryFile): Promise<void> {
    return this.file.write(payload);
  }
}
