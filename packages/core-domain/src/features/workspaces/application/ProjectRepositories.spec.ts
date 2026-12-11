import { describe, expect, it } from 'vitest';
import { type GitBranchGateway } from '../domain/GitBranchGateway';
import { normalizeRepositorySettings, Project } from '../domain/Project';
import { ProjectPath } from '../domain/ProjectPath';
import { type RepositoryDiscoveryGateway } from '../domain/RepositoryDiscoveryGateway';
import { Workspace } from '../domain/Workspace';
import { WorkspaceName } from '../domain/WorkspaceName';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { ListProjectBranchesUseCase } from './ListProjectBranchesUseCase';
import { ListProjectRepositoriesUseCase } from './ListProjectRepositoriesUseCase';
import { SetProjectRepositorySettingsUseCase } from './SetProjectRepositorySettingsUseCase';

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

describe('Configuração por repositório filho', () => {
  it('normaliza caminhos, descarta inseguros e o que é igual ao padrão', () => {
    expect(
      normalizeRepositorySettings({
        './backend/': { enabled: true, mainBranches: [' develop ', 'develop'] },
        handoffs: { enabled: false, mainBranches: [] },
        frontend: { enabled: true, mainBranches: [] },
        '../fora': { enabled: false, mainBranches: [] },
        '.git': { enabled: false, mainBranches: [] }
      })
    ).toEqual({
      backend: { enabled: true, mainBranches: ['develop'] },
      handoffs: { enabled: false, mainBranches: [] }
    });
  });

  it('salva o mapa inteiro, filho sem nada salvo fica ligado e mainBranches da pasta não muda', async () => {
    const repo = buildRepo();
    const saved = await new SetProjectRepositorySettingsUseCase(repo).execute({
      workspaceId: 'w1',
      projectId: 'p1',
      settings: { backend: { enabled: true, mainBranches: ['develop'] }, handoffs: { enabled: false, mainBranches: [] } }
    });
    expect(saved.ok).toBe(true);
    const project = (await repo.findById('w1'))?.projects[0];
    expect(project?.settingsOf('backend')).toEqual({ enabled: true, mainBranches: ['develop'] });
    expect(project?.settingsOf('handoffs').enabled).toBe(false);
    expect(project?.settingsOf('frontend')).toEqual({ enabled: true, mainBranches: [] });
    expect(project?.mainBranches).toEqual([]);
    const missing = await new SetProjectRepositorySettingsUseCase(repo).execute({ workspaceId: 'w1', projectId: 'x', settings: {} });
    expect(missing.ok).toBe(false);
  });

  it('lista as branches do filho pelo caminho dele e separa as salvas que sumiram', async () => {
    const repo = buildRepo();
    await new SetProjectRepositorySettingsUseCase(repo).execute({
      workspaceId: 'w1',
      projectId: 'p1',
      settings: { backend: { enabled: true, mainBranches: ['develop', 'antiga'] } }
    });
    const asked: string[] = [];
    const git: GitBranchGateway = {
      listBranches: async (folder) => {
        asked.push(folder);
        return [{ name: 'develop', isCurrent: true, isRemoteOnly: false }];
      }
    };
    const useCase = new ListProjectBranchesUseCase(repo, git);
    const listed = await useCase.execute({ workspaceId: 'w1', projectId: 'p1', repositoryPath: 'backend' });
    expect(asked).toEqual(['/tmp/flake/backend']);
    expect(listed.ok && listed.value.selected).toEqual(['develop']);
    expect(listed.ok && listed.value.missing).toEqual(['antiga']);

    const outside = await useCase.execute({ workspaceId: 'w1', projectId: 'p1', repositoryPath: '../x' });
    expect(outside.ok && outside.value.branches).toEqual([]);
    expect(asked).toHaveLength(1);
  });
});
