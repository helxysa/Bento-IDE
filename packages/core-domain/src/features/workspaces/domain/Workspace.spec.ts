import { describe, expect, it } from 'vitest';
import { Project } from './Project';
import { ProjectPath } from './ProjectPath';
import { Workspace } from './Workspace';
import {
  DuplicateProjectPathError,
  InvalidProjectPathError,
  InvalidWorkspaceNameError,
  ProjectNotFoundError
} from './WorkspaceErrors';
import { WorkspaceName } from './WorkspaceName';

describe('Workspaces Domain (OOP Invariants)', () => {
  it('WorkspaceName faz trim e rejeita vazio ou > 50 caracteres', () => {
    const valid = WorkspaceName.create('  Falcon  ');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.value).toBe('Falcon');
    }

    const empty = WorkspaceName.create('   ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error).toBeInstanceOf(InvalidWorkspaceNameError);
    }

    const tooLong = WorkspaceName.create('a'.repeat(51));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.error).toBeInstanceOf(InvalidWorkspaceNameError);
    }
  });

  it('ProjectPath normaliza barras finais e rejeita caminhos relativos', () => {
    const valid = ProjectPath.create(' /home/user/projetos/api/// ');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.value).toBe('/home/user/projetos/api');
      expect(valid.value.folderName).toBe('api');
    }

    const relative = ProjectPath.create('projetos/api');
    expect(relative.ok).toBe(false);
    if (!relative.ok) {
      expect(relative.error).toBeInstanceOf(InvalidProjectPathError);
    }
  });

  it('Workspace bloqueia duplicidade de caminho e permite remoção válida', () => {
    const nameRes = WorkspaceName.create('Falcon');
    const path1Res = ProjectPath.create('/home/user/projeto-x');
    const path2Res = ProjectPath.create('/home/user/projeto-x/');
    expect(nameRes.ok && path1Res.ok && path2Res.ok).toBe(true);
    if (!nameRes.ok || !path1Res.ok || !path2Res.ok) {
      return;
    }

    const workspace = Workspace.create({ id: 'ws-1', name: nameRes.value });
    const p1 = Project.create({ id: 'p-1', path: path1Res.value });
    const p2 = Project.create({ id: 'p-2', path: path2Res.value });

    expect(workspace.attachProject(p1).ok).toBe(true);

    const duplicate = workspace.attachProject(p2);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error).toBeInstanceOf(DuplicateProjectPathError);
    }

    const missingRemove = workspace.removeProject('nao-existe');
    expect(missingRemove.ok).toBe(false);
    if (!missingRemove.ok) {
      expect(missingRemove.error).toBeInstanceOf(ProjectNotFoundError);
    }

    const removed = workspace.removeProject('p-1');
    expect(removed.ok).toBe(true);
    expect(workspace.projects).toHaveLength(0);
  });
});
