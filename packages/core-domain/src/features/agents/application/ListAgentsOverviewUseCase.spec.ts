import { describe, expect, it } from 'vitest';
import { TaskTab } from '../../task-tabs/domain/TaskTab';
import { TaskTabTitle } from '../../task-tabs/domain/TaskTabTitle';
import { Project } from '../../workspaces/domain/Project';
import { ProjectPath } from '../../workspaces/domain/ProjectPath';
import { Workspace } from '../../workspaces/domain/Workspace';
import { WorkspaceName } from '../../workspaces/domain/WorkspaceName';
import { type AgentProbe } from '../domain/AgentStatus';
import { ListAgentsOverviewUseCase } from './ListAgentsOverviewUseCase';

function tab(id: string, index: number, session: string, title: string): TaskTab {
  const parsed = TaskTabTitle.create(title);
  if (!parsed.ok) {
    throw new Error('título inválido no teste');
  }
  return TaskTab.create({
    id,
    workspaceId: 'w1',
    projectId: 'p1',
    title: parsed.value,
    index,
    workspaceDirectory: '/tmp/p',
    branchName: index === 1 ? null : `feat-${index}`,
    isRootTab: index === 1,
    tmuxSessionName: session,
    portOffset: index
  });
}

function tagged(item: TaskTab): TaskTab {
  item.applyTag('feat');
  return item;
}

function workspace(): Workspace {
  const name = WorkspaceName.create('Projeto A');
  const path = ProjectPath.create('/tmp/api');
  if (!name.ok || !path.ok) {
    throw new Error('dados inválidos no teste');
  }
  return Workspace.create({
    id: 'w1',
    name: name.value,
    projects: [Project.create({ id: 'p1', path: path.value })]
  });
}

describe('ListAgentsOverviewUseCase', () => {
  it('agrupa por workspace e projeto, ordena por aba e deriva o status de cada sessão', async () => {
    const fakeWorkspace = workspace();
    const probes = new Map<string, AgentProbe>([
      ['s2', { sessionExists: true, claudeRunning: true, paneTitle: '⠂ Criar testes', lastActivityEpochSec: 1 }],
      ['s1', { sessionExists: true, claudeRunning: false, paneTitle: '✳ Login', lastActivityEpochSec: 1 }]
    ]);
    const useCase = new ListAgentsOverviewUseCase(
      { findAll: async () => [fakeWorkspace], findById: async () => null, save: async () => undefined, delete: async () => undefined },
      {
        findByProject: async () => [tagged(tab('t2', 2, 's2', 'Aba 2')), tab('t1', 1, 's1', 'Aba 1'), tab('t3', 3, 's3', 'Aba 3')],
        findById: async () => null,
        save: async () => undefined,
        saveMany: async () => undefined,
        delete: async () => undefined
      },
      { probeAll: async () => probes },
      () => new Date('2026-01-01T00:00:00Z')
    );

    const overview = await useCase.execute();
    const agents = overview.workspaces[0]?.projects[0]?.agents ?? [];

    expect(overview.workspaces[0]?.workspaceName).toBe('Projeto A');
    expect(agents.map((agent) => agent.tabId)).toEqual(['t1', 't2', 't3']);
    expect(agents.map((agent) => agent.status)).toEqual(['inactive', 'active', 'inactive']);
    expect(agents[0]?.title).toBe('Aba 1');
    expect(agents.map((agent) => agent.tag)).toEqual([undefined, 'feat', undefined]);
    expect(agents[1]?.title).toBe('Aba 2');
    expect(agents.map((agent) => agent.conversation)).toEqual([null, 'Criar testes', null]);
    expect(agents[2]?.title).toBe('Aba 3');
  });
});
