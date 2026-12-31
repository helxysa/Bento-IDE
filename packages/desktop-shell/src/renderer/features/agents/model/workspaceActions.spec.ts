import { describe, expect, it } from 'vitest';
import { createWorkspaceActions } from './workspaceActions';

const ok = { ok: true as const };
const fail = { ok: false as const, error: { message: 'disco cheio' } };

function setup(response: typeof ok | typeof fail = ok) {
  const calls: unknown[] = [];
  const actions = createWorkspaceActions({
    ids: () => ['a', 'b', 'c'],
    reorder: async (ids) => (calls.push(['reorder', ids]), response),
    setColor: async (id, color) => (calls.push(['color', id, color]), response),
    refresh: async () => void calls.push('refresh'),
    onError: (message) => void calls.push(['error', message]),
    onColorChanged: (id, color) => void calls.push(['changed', id, color])
  });
  return { actions, calls };
}

describe('ordem e cor pela lateral', () => {
  it('mover para baixo grava todos os ids na ordem nova e relê a lista', async () => {
    const { actions, calls } = setup();
    await actions.move('a', 1);
    expect(calls).toEqual([['error', null], ['reorder', ['b', 'a', 'c']], 'refresh']);
  });

  it('na ponta não grava nada', async () => {
    const { actions, calls } = setup();
    await actions.move('a', -1);
    expect(calls).toEqual([]);
  });

  it('escolher cor grava, avisa o shell e relê', async () => {
    const { actions, calls } = setup();
    await actions.color('b', 'laranja');
    expect(calls).toEqual([['error', null], ['color', 'b', 'laranja'], ['changed', 'b', 'laranja'], 'refresh']);
  });

  it('erro aparece e a lista é relida, sem avisar o shell', async () => {
    const { actions, calls } = setup(fail);
    await actions.color('b', 'laranja');
    expect(calls).toEqual([['error', null], ['color', 'b', 'laranja'], ['error', 'disco cheio'], 'refresh']);
  });

  it('um clique por vez: o segundo, antes de reler, é ignorado', async () => {
    const { actions, calls } = setup();
    await Promise.all([actions.move('a', 1), actions.move('b', 1)]);
    expect(calls.filter((call) => Array.isArray(call) && call[0] === 'reorder')).toHaveLength(1);
  });
});
