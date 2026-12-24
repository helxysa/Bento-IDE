import { describe, expect, it } from 'vitest';
import { TaskTab } from '../../task-tabs/domain/TaskTab';
import { TaskTabTitle } from '../../task-tabs/domain/TaskTabTitle';
import { Project } from '../../workspaces/domain/Project';
import { ProjectPath } from '../../workspaces/domain/ProjectPath';
import { Workspace } from '../../workspaces/domain/Workspace';
import { WorkspaceName } from '../../workspaces/domain/WorkspaceName';
import { type CatalogSkill, type InstalledSkillState } from '../domain/ProjectSkill';
import {
  DeclineProjectSkillsUseCase,
  GetProjectSkillsUseCase,
  InstallProjectSkillsUseCase,
  type ProjectSkillsDeps,
  RemoveProjectSkillUseCase
} from './ProjectSkillsUseCases';

function tab(id: string, directory: string): TaskTab {
  const title = TaskTabTitle.create(id);
  if (!title.ok) {
    throw new Error('título inválido');
  }
  return TaskTab.create({ id, workspaceId: 'w1', projectId: 'p1', title: title.value, index: 1, workspaceDirectory: directory, branchName: null, isRootTab: true, tmuxSessionName: id, portOffset: 0 });
}

function workspace(): Workspace {
  const folder = ProjectPath.create('/proj');
  const name = WorkspaceName.create('W');
  if (!folder.ok || !name.ok) {
    throw new Error('fixture inválida');
  }
  return Workspace.create({ id: 'w1', name: name.value, projects: [Project.create({ id: 'p1', path: folder.value })] });
}

const CATALOG: CatalogSkill[] = [
  { name: 'bento-abas', summary: 'Abas', version: 2, hash: 'h2' },
  { name: 'bento-quadro', summary: 'Quadro', version: 1, hash: 'q1' }
];

interface World {
  readonly disk: Map<string, InstalledSkillState>;
  readonly calls: string[];
  readonly declined: Set<string>;
  autoInstall: boolean;
}

function setup(initial: Record<string, InstalledSkillState> = {}): { world: World; deps: ProjectSkillsDeps } {
  const tabs = [tab('t1', '/proj'), tab('t2', '/proj/worktrees/x')];
  const world: World = { disk: new Map(Object.entries(initial)), calls: [], declined: new Set(), autoInstall: false };
  const ws = workspace();
  const deps: ProjectSkillsDeps = {
    tabs: {
      findAll: async () => tabs,
      findByProject: async () => tabs,
      findById: async (id) => tabs.find((item) => item.id === id) ?? null,
      save: async () => undefined,
      saveMany: async () => undefined,
      delete: async () => undefined
    },
    workspaces: { findAll: async () => [ws], findById: async (id) => (id === 'w1' ? ws : null), save: async () => undefined, delete: async () => undefined, saveOrder: async () => undefined },
    catalog: { list: async () => CATALOG },
    skills: {
      inspect: async (_dir, name) => world.disk.get(name) ?? { exists: false, marker: null, hash: null },
      install: async (dir, skill) => {
        world.calls.push(`install ${dir} ${skill.name}`);
        world.disk.set(skill.name, { exists: true, marker: { version: skill.version, hash: skill.hash }, hash: skill.hash });
      },
      remove: async (dir, name) => {
        world.calls.push(`remove ${dir} ${name}`);
        world.disk.delete(name);
      },
      linkInto: async (dir, dirs) => void world.calls.push(`link ${dir} -> ${dirs.join(',')}`)
    },
    prompts: { isDeclined: async (id) => world.declined.has(id), decline: async (id) => void world.declined.add(id) },
    autoInstall: async () => world.autoInstall
  };
  return { world, deps };
}

const installed = (version: number, hash: string, current = hash): InstalledSkillState => ({ exists: true, marker: { version, hash }, hash: current });

describe('skills do Bento no projeto', () => {
  it('projeto sem nenhuma: oferece instalar e não escreve nada', async () => {
    const { world, deps } = setup();
    const dto = await new GetProjectSkillsUseCase(deps).execute('t1');
    expect(dto.offerInstall).toBe(true);
    expect(dto.skills.map((skill) => skill.status)).toEqual(['missing', 'missing']);
    expect(world.calls).toEqual([]);
  });

  it('projeto que já tinha só uma do Bento: oferece a nova do catálogo, sem instalar sozinho; pasta alheia não conta', async () => {
    const { world, deps } = setup({ 'bento-abas': installed(2, 'h2') });
    world.autoInstall = true;
    const dto = await new GetProjectSkillsUseCase(deps).execute('t1');
    expect(dto.skills.map((skill) => skill.status)).toEqual(['installed', 'missing']);
    expect(dto.offerInstall).toBe(true);
    expect(world.calls).toEqual([]);
    const foreign = setup({ 'bento-abas': { exists: true, marker: null, hash: 'dela' } });
    expect((await new GetProjectSkillsUseCase(foreign.deps).execute('t1')).offerInstall).toBe(false);
    await new DeclineProjectSkillsUseCase(deps).execute('t1');
    expect((await new GetProjectSkillsUseCase(deps).execute('t1')).offerInstall).toBe(false);
  });

  it('com a opção de Ferramentas ligada instala tudo sozinho na pasta do projeto e liga nas worktrees das abas', async () => {
    const { world, deps } = setup();
    world.autoInstall = true;
    const dto = await new GetProjectSkillsUseCase(deps).execute('t1');
    expect(world.calls).toEqual(['install /proj bento-abas', 'install /proj bento-quadro', 'link /proj -> /proj/worktrees/x']);
    expect(dto.changedNow).toEqual(['bento-abas', 'bento-quadro']);
    expect(dto.offerInstall).toBe(false);
  });

  it('"Nunca neste projeto" vence a instalação sozinha e para de perguntar', async () => {
    const { world, deps } = setup();
    world.autoInstall = true;
    expect((await new DeclineProjectSkillsUseCase(deps).execute('t1')).offerInstall).toBe(false);
    await new GetProjectSkillsUseCase(deps).execute('t1');
    expect(world.calls).toEqual([]);
  });

  it('intocada e velha atualiza sozinha; editada à mão fica com "atualização disponível"', async () => {
    const { world, deps } = setup({ 'bento-abas': installed(1, 'h1'), 'bento-quadro': installed(0, 'q0', 'mexida') });
    const dto = await new GetProjectSkillsUseCase(deps).execute('t1');
    expect(world.calls).toEqual(['install /proj bento-abas', 'link /proj -> /proj/worktrees/x']);
    expect(dto.skills.map((skill) => skill.status)).toEqual(['installed', 'update-available']);
    expect(dto.changedNow).toEqual(['bento-abas']);
  });

  it('"Atualizar" de uma sobrescreve a editada; "Instalar todas" deixa a editada como está', async () => {
    const { world, deps } = setup({ 'bento-quadro': installed(0, 'q0', 'mexida') });
    await new InstallProjectSkillsUseCase(deps).execute('t1', null);
    expect(world.calls[0]).toBe('install /proj bento-abas');
    expect(world.calls).not.toContain('install /proj bento-quadro');
    const dto = await new InstallProjectSkillsUseCase(deps).execute('t1', 'bento-quadro');
    expect(dto.skills.every((skill) => skill.status === 'installed')).toBe(true);
  });

  it('pasta com o mesmo nome sem a marca do Bento: recusa instalar e remover', async () => {
    const { world, deps } = setup({ 'bento-abas': { exists: true, marker: null, hash: 'dela' } });
    await expect(new InstallProjectSkillsUseCase(deps).execute('t1', 'bento-abas')).rejects.toThrow(/sem a marca do Bento/);
    await expect(new RemoveProjectSkillUseCase(deps).execute('t1', 'bento-abas')).rejects.toThrow(/não foi instalada pelo Bento/);
    expect(world.calls).toEqual([]);
  });

  it('remove só a do Bento; nome fora do catálogo é recusado', async () => {
    const { world, deps } = setup({ 'bento-abas': installed(2, 'h2') });
    const dto = await new RemoveProjectSkillUseCase(deps).execute('t1', 'bento-abas');
    expect(world.calls).toEqual(['remove /proj bento-abas']);
    expect(dto.skills[0]?.status).toBe('missing');
    await expect(new RemoveProjectSkillUseCase(deps).execute('t1', '../x')).rejects.toThrow(/catálogo/);
    await expect(new InstallProjectSkillsUseCase(deps).execute('t1', 'bento-outra')).rejects.toThrow(/catálogo/);
  });

  it('aba desconhecida não chega ao disco', async () => {
    const { world, deps } = setup();
    await expect(new GetProjectSkillsUseCase(deps).execute('nenhuma')).rejects.toThrow(/Aba/);
    expect(world.calls).toEqual([]);
  });
});
