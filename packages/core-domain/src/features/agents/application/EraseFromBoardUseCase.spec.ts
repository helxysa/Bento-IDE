import { describe, expect, it } from 'vitest';
import { type TaskTabRepository } from '../../task-tabs';
import { digestBoard } from '../domain/BoardDigest';
import { type SceneElement } from '../domain/FlowBoardLayout';
import { EraseFromBoardUseCase } from './EraseFromBoardUseCase';

const BOARD: SceneElement[] = [
  { id: 'a', type: 'rectangle', version: 1, x: 0, y: 0, groupIds: ['g'] },
  { id: 'at', type: 'text', containerId: 'a', text: 'Revisão do PR', x: 0, y: 0 },
  { id: 'img', type: 'image', x: 0, y: 0, groupIds: ['g'] },
  { id: 'b', type: 'rectangle', x: 300, y: 0 },
  { id: 'bt', type: 'text', containerId: 'b', text: 'Publicar', x: 0, y: 0 },
  { id: 'r', type: 'arrow', startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' } },
  { id: 'n', type: 'text', text: 'Lembrete solto', x: 0, y: 500 },
  { id: 'card', type: 'rectangle', x: 0, y: 900, customData: { bentoCard: 2 } }
];

function harness() {
  let stored = JSON.stringify({ type: 'excalidraw', elements: BOARD });
  const notices: unknown[] = [];
  const useCase = new EraseFromBoardUseCase({
    tabs: { findById: async () => ({ workspaceId: 'w' }) } as unknown as TaskTabRepository,
    boards: { load: async () => stored, save: async (_id, scene) => void (stored = scene) },
    notifier: { flowAdded: (_id, patch) => void notices.push(patch) },
    now: () => 10
  });
  const elements = () => (JSON.parse(stored) as { elements: SceneElement[] }).elements;
  return { useCase, notices, elements, alive: () => elements().filter((item) => item['isDeleted'] !== true).map((item) => item['id']) };
}

describe('apagar do Quadro', () => {
  it('apaga o item achado sem acento, com texto, print e setas dele; o resto fica', async () => {
    const board = harness();
    expect(await board.useCase.execute('t', { filters: ['revisao'] })).toEqual({ removed: ['Revisão do PR'] });
    expect(board.alive()).toEqual(['b', 'bt', 'n', 'card']);
    expect(board.elements()[0]).toMatchObject({ isDeleted: true, version: 2 });
    expect(board.notices).toEqual([{ elements: [], files: {}, removedIds: ['a', 'img', 'r', 'at'] }]);
    expect(digestBoard(board.elements()).items).toEqual(['Publicar', 'Lembrete solto']);
  });

  it('"tudo" limpa o quadro, menos os cartões dos agentes', async () => {
    const board = harness();
    await board.useCase.execute('t', { all: true });
    expect(board.alive()).toEqual(['card']);
  });

  it('nada achado não grava nem avisa', async () => {
    const board = harness();
    expect(await board.useCase.execute('t', { filters: ['nada', '  '] })).toEqual({ removed: [] });
    expect(board.notices).toEqual([]);
  });
});
