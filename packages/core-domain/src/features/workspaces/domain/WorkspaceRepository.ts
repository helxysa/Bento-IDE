import { type Workspace } from './Workspace';

export interface WorkspaceRepository {
  findAll(): Promise<ReadonlyArray<Workspace>>;
  findById(workspaceId: string): Promise<Workspace | null>;
  save(workspace: Workspace): Promise<void>;
  delete(workspaceId: string): Promise<void>;
  /** Grava a nova ordem (os mesmos ids, em outra sequência). */
  saveOrder(orderedIds: ReadonlyArray<string>): Promise<void>;
}
