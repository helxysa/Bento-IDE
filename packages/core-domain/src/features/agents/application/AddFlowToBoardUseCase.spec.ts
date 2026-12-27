import { describe, expect, it } from 'vitest';
import { TaskTab } from '../../task-tabs/domain/TaskTab';
import { TaskTabTitle } from '../../task-tabs/domain/TaskTabTitle';
import { AddFlowToBoardUseCase } from './AddFlowToBoardUseCase';

function tab(): TaskTab {
  const title = TaskTabTitle.create('Aba 1');
  if (!title.ok) {
    throw new Error('título inválido no teste');
  }
  return TaskTab.create({
    id: 't1',
    workspaceId: 'w1',
    projectId: 'p1',
    title: title.value,
    index: 1,
    workspaceDirectory: '/p',
    branchName: null,
    isRootTab: true,
    tmuxSessionName: 'bento_p_1',
    portOffset: 1
  });
}

const tabs = {
  findAll: async () => [tab()],
  findByProject: async () => [tab()],
  findById: async (id: string) => (id === 't1' ? tab() : null),
  update: async <T>(change: (items: TaskTab[]) => T) => change([]),
  delete: async () => undefined
};

function setup(initial: string | null) {
  const store = new Map<string, string>(initial ? [['w1', initial]] : []);
  const notified: string[] = [];
  let next = 0;
  const useCase = new AddFlowToBoardUseCase({
    tabs,
    boards: { load: async (id) => store.get(id) ?? null, save: async (id, scene) => void store.set(id, scene) },
    notifier: { flowAdded: (workspaceId) => void notified.push(workspaceId) },
    newId: () => `n${++next}`,
    now: () => 1
  });
  return { store, notified, useCase };
}

const diagram = { title: 'Fluxo', steps: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], links: [] };

describe('AddFlowToBoardUseCase', () => {
  it('acrescenta ao quadro do workspace da aba, mantém o que existia e avisa a janela', async () => {
    const existing = JSON.stringify({ type: 'excalidraw', elements: [{ id: 'velho', type: 'text', x: 0, y: 0, width: 1, height: 1 }], files: { f: { id: 'f' } } });
    const { store, notified, useCase } = setup(existing);
    const result = await useCase.execute('t1', diagram);
    const scene = JSON.parse(store.get('w1') ?? '{}') as { elements: Array<{ id: string }>; files: Record<string, unknown> };
    expect(scene.elements[0]?.id).toBe('velho');
    expect(scene.elements).toHaveLength(1 + result.elements);
    expect(Object.keys(scene.files)).toEqual(['f']);
    expect(notified).toEqual(['w1']);
  });

  it('quadro novo: cria a cena', async () => {
    const { store, useCase } = setup(null);
    await useCase.execute('t1', diagram);
    expect(JSON.parse(store.get('w1') ?? '{}')).toMatchObject({ type: 'excalidraw' });
  });

  it('aba desconhecida não grava nada', async () => {
    const { store, useCase } = setup(null);
    await expect(useCase.execute('zz', diagram)).rejects.toThrow('Aba não encontrada');
    expect(store.size).toBe(0);
  });
});
