import { describe, expect, it } from 'vitest';
import { type IdGenerator } from '../../../shared';
import { type Workspace } from '../domain/Workspace';
import {
  DuplicateProjectPathError,
  DuplicateWorkspaceNameError,
  ProjectNotFoundError,
  WorkspaceNotFoundError
} from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { AttachProjectFolderUseCase } from './AttachProjectFolderUseCase';
import { CreateWorkspaceUseCase } from './CreateWorkspaceUseCase';
import { DeleteWorkspaceUseCase } from './DeleteWorkspaceUseCase';
import { ListWorkspacesUseCase } from './ListWorkspacesUseCase';
import { RemoveProjectFromWorkspaceUseCase } from './RemoveProjectFromWorkspaceUseCase';

class InMemoryWorkspaceRepository implements WorkspaceRepository {
  private readonly items = new Map<string, Workspace>();

  public async findAll(): Promise<ReadonlyArray<Workspace>> {
    return Array.from(this.items.values());
  }

  public async findById(workspaceId: string): Promise<Workspace | null> {
    return this.items.get(workspaceId) ?? null;
  }

  public async save(workspace: Workspace): Promise<void> {
    this.items.set(workspace.id, workspace);
  }

  public async delete(workspaceId: string): Promise<void> {
    this.items.delete(workspaceId);
  }

  public async saveOrder(orderedIds: ReadonlyArray<string>): Promise<void> {
    const ordered = orderedIds.flatMap((id) => {
      const item = this.items.get(id);
      return item ? [item] : [];
    });
    this.items.clear();
    ordered.forEach((item) => this.items.set(item.id, item));
  }
}

class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  public next(): string {
    this.counter += 1;
    return `id-${this.counter}`;
  }
}

function createTestSuite() {
  const repo = new InMemoryWorkspaceRepository();
  const ids = new SequentialIdGenerator();
  return {
    createUseCase: new CreateWorkspaceUseCase(repo, ids),
    listUseCase: new ListWorkspacesUseCase(repo),
    attachUseCase: new AttachProjectFolderUseCase(repo, ids),
    removeProjectUseCase: new RemoveProjectFromWorkspaceUseCase(repo),
    deleteWorkspaceUseCase: new DeleteWorkspaceUseCase(repo)
  };
}

describe('Workspace Use Cases', () => {
  it('cria Workspace apenas com nome e bloqueia duplicidade case-insensitive', async () => {
    const { createUseCase, listUseCase } = createTestSuite();

    const created = await createUseCase.execute({ name: 'Falcon' });
    expect(created.ok).toBe(true);

    const dupName = await createUseCase.execute({ name: 'falcon' });
    expect(dupName.ok).toBe(false);
    if (!dupName.ok) {
      expect(dupName.error).toBeInstanceOf(DuplicateWorkspaceNameError);
    }

    const listed = await listUseCase.execute();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.name).toBe('Falcon');
  });

  it('vincula múltiplas pastas e bloqueia pasta duplicada na mesma Workspace', async () => {
    const { createUseCase, attachUseCase, listUseCase } = createTestSuite();
    const created = await createUseCase.execute({ name: 'Falcon' });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const attach1 = await attachUseCase.execute({
      workspaceId: created.value.id,
      folderPath: '/home/dev/projeto-x'
    });
    const attach2 = await attachUseCase.execute({
      workspaceId: created.value.id,
      folderPath: '/home/dev/projeto-y'
    });
    expect(attach1.ok && attach2.ok).toBe(true);

    const dupFolder = await attachUseCase.execute({
      workspaceId: created.value.id,
      folderPath: '/home/dev/projeto-x/'
    });
    expect(dupFolder.ok).toBe(false);
    if (!dupFolder.ok) {
      expect(dupFolder.error).toBeInstanceOf(DuplicateProjectPathError);
    }

    const listed = await listUseCase.execute();
    expect(listed[0]?.projects).toHaveLength(2);
  });

  it('remove projeto existente, valida erros de inexistência e exclui Workspace', async () => {
    const {
      createUseCase,
      attachUseCase,
      removeProjectUseCase,
      deleteWorkspaceUseCase,
      listUseCase
    } = createTestSuite();

    const created = await createUseCase.execute({ name: 'Falcon' });
    if (!created.ok) {
      return;
    }

    const attached = await attachUseCase.execute({
      workspaceId: created.value.id,
      folderPath: '/home/dev/projeto-x'
    });
    const projectId = attached.ok ? attached.value.projects[0]?.id ?? '' : '';

    const removed = await removeProjectUseCase.execute({
      workspaceId: created.value.id,
      projectId
    });
    expect(removed.ok).toBe(true);

    const missingProject = await removeProjectUseCase.execute({
      workspaceId: created.value.id,
      projectId: 'inexistente'
    });
    expect(missingProject.ok).toBe(false);
    if (!missingProject.ok) {
      expect(missingProject.error).toBeInstanceOf(ProjectNotFoundError);
    }

    const deleted = await deleteWorkspaceUseCase.execute({ workspaceId: created.value.id });
    expect(deleted.ok).toBe(true);
    expect(await listUseCase.execute()).toHaveLength(0);

    const missingWs = await deleteWorkspaceUseCase.execute({ workspaceId: 'nao-existe' });
    expect(missingWs.ok).toBe(false);
    if (!missingWs.ok) {
      expect(missingWs.error).toBeInstanceOf(WorkspaceNotFoundError);
    }
  });
});
