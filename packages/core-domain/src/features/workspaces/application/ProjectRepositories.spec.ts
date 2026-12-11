import { describe, expect, it } from 'vitest';
import { Project } from '../domain/Project';
import { ProjectPath } from '../domain/ProjectPath';
import { type RepositoryDiscoveryGateway } from '../domain/RepositoryDiscoveryGateway';
import { Workspace } from '../domain/Workspace';
import { WorkspaceName } from '../domain/WorkspaceName';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { ListProjectRepositoriesUseCase } from './ListProjectRepositoriesUseCase';

function buildRepo(): WorkspaceRepository {
  const folder = ProjectPath.create('/tmp/flake');
  const name = WorkspaceName.create('Flake');
  if (!folder.ok || !name.ok) {
    throw new Error('fixture inválida');
  }
  const workspace = Workspace.create({
    id: 'w1',
    name: name.value,
    projects: [Project.create({ id: 'p1', path: folder.value })]
  });
  return {
    findAll: async () => [workspace],
    findById: async (id) => (id === 'w1' ? workspace : null),
    save: async () => undefined,
    delete: async () => undefined
  };
}

describe('Repositórios da pasta vinculada', () => {
  it('pergunta à descoberta pelo caminho da pasta vinculada', async () => {
    const asked: string[] = [];
    const discovery: RepositoryDiscoveryGateway = {
      discover: async (folder) => {
        asked.push(folder);
        return {
          insideRepository: false,
          truncated: false,
          repositories: [{ relativePath: 'backend', name: 'backend', currentBranch: 'develop' }]
        };
      }
    };
    const result = await new ListProjectRepositoriesUseCase(buildRepo(), discovery).execute({
      workspaceId: 'w1',
      projectId: 'p1'
    });
    expect(asked).toEqual(['/tmp/flake']);
    expect(result.ok && result.value.repositories.map((item) => item.relativePath)).toEqual(['backend']);
  });

  it('workspace ou pasta inexistente vira erro, sem consultar o disco', async () => {
    let calls = 0;
    const discovery: RepositoryDiscoveryGateway = {
      discover: async () => {
        calls += 1;
        return { insideRepository: false, truncated: false, repositories: [] };
      }
    };
    const useCase = new ListProjectRepositoriesUseCase(buildRepo(), discovery);
    const noWorkspace = await useCase.execute({ workspaceId: 'x', projectId: 'p1' });
    const noProject = await useCase.execute({ workspaceId: 'w1', projectId: 'x' });
    expect(noWorkspace.ok ? null : noWorkspace.error.code).toBe('WORKSPACE_NOT_FOUND');
    expect(noProject.ok ? null : noProject.error.code).toBe('PROJECT_NOT_FOUND');
    expect(calls).toBe(0);
  });
});
