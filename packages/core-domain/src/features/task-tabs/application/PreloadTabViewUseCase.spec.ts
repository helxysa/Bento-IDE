import { describe, expect, it } from 'vitest';
import { TaskTab, type TaskTabStatus } from '../domain/TaskTab';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type EnsureTerminalSessionRequest, type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { PreloadTabViewUseCase } from './PreloadTabViewUseCase';

function tab(id: string, index: number, status: TaskTabStatus, projectId = 'p1'): TaskTab {
  const title = TaskTabTitle.create(`Aba ${id}`);
  if (!title.ok) {
    throw title.error;
  }
  // Duas abas na mesma pasta: a pré-carga escolhe pelo id, nunca pela pasta.
  return TaskTab.create({
    id,
    workspaceId: 'ws',
    projectId,
    title: title.value,
    index,
    status,
    workspaceDirectory: '/repo',
    branchName: null,
    isRootTab: index === 1,
    tmuxSessionName: `bento_${id}`,
    portOffset: index
  });
}

function setup(tabs: ReadonlyArray<TaskTab>) {
  const sessions: EnsureTerminalSessionRequest[] = [];
  const repository = { findByProject: async (projectId: string) => tabs.filter((item) => item.projectId === projectId) } as unknown as TaskTabRepository;
  const terminal = { ensureSession: async (request: EnsureTerminalSessionRequest) => void sessions.push(request) } as unknown as TerminalSessionGateway;
  return { useCase: new PreloadTabViewUseCase(repository, terminal), sessions };
}

describe('PreloadTabViewUseCase', () => {
  it('escolhe a aba que abriria primeiro (ativa gravada) e deixa a sessão tmux dela de pé', async () => {
    const { useCase, sessions } = setup([tab('a', 1, 'background'), tab('b', 2, 'active')]);
    const chosen = await useCase.execute({ projectId: 'p1', isWarm: () => false });
    expect(chosen?.id).toBe('b');
    expect(sessions.map((item) => item.sessionName)).toEqual(['bento_b']);
  });

  it('a aba lembrada pela barra vence, se ainda for do projeto', async () => {
    const { useCase } = setup([tab('a', 1, 'background'), tab('b', 2, 'active'), tab('x', 1, 'active', 'p2')]);
    expect((await useCase.execute({ projectId: 'p1', preferredTabId: 'a', isWarm: () => false }))?.id).toBe('a');
    expect((await useCase.execute({ projectId: 'p1', preferredTabId: 'x', isWarm: () => false }))?.id).toBe('b');
  });

  it('pedido exato (hover numa aba): aba de outro projeto ou fechada não vira outra', async () => {
    const { useCase, sessions } = setup([tab('a', 1, 'active')]);
    expect(await useCase.execute({ projectId: 'p1', preferredTabId: 'sumiu', exact: true, isWarm: () => false })).toBeNull();
    expect(sessions).toEqual([]);
  });

  it('view já quente ou projeto sem abas: nada a fazer, nenhuma sessão criada', async () => {
    const { useCase, sessions } = setup([tab('a', 1, 'active')]);
    expect(await useCase.execute({ projectId: 'p1', isWarm: (id) => id === 'a' })).toBeNull();
    expect(await useCase.execute({ projectId: 'vazio', isWarm: () => false })).toBeNull();
    expect(sessions).toEqual([]);
  });
});
