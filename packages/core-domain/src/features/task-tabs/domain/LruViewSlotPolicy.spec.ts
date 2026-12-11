import { describe, expect, it } from 'vitest';
import { DEFAULT_MAX_ACTIVE_VIEWS, LOW_MEMORY_MAX_ACTIVE_VIEWS, LruViewSlotPolicy } from './LruViewSlotPolicy';

function touchAll(policy: LruViewSlotPolicy, ids: ReadonlyArray<string>): Array<string | null> {
  return ids.map((id) => policy.touch(id).evictedTabId);
}

describe('LruViewSlotPolicy', () => {
  it('mantém até 6 views vivas: voltar a qualquer uma delas não despeja nada', () => {
    const policy = new LruViewSlotPolicy();
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(touchAll(policy, ids)).toEqual([null, null, null, null, null, null]);
    expect(touchAll(policy, ['a', 'c', 'f', 'b'])).toEqual([null, null, null, null]);
    expect(policy.getMountedTabIds()).toHaveLength(DEFAULT_MAX_ACTIVE_VIEWS);
  });

  it('a 7ª aba despeja a menos usada', () => {
    const policy = new LruViewSlotPolicy();
    touchAll(policy, ['a', 'b', 'c', 'd', 'e', 'f']);
    policy.touch('a');
    expect(policy.touch('g').evictedTabId).toBe('b');
  });

  it('com pouca memória, cada troca despeja uma view até voltar ao teto menor, nunca a aba tocada', () => {
    let lowMemory = false;
    const policy = new LruViewSlotPolicy(DEFAULT_MAX_ACTIVE_VIEWS, () =>
      lowMemory ? LOW_MEMORY_MAX_ACTIVE_VIEWS : DEFAULT_MAX_ACTIVE_VIEWS
    );
    touchAll(policy, ['a', 'b', 'c', 'd', 'e']);
    lowMemory = true;
    expect(touchAll(policy, ['a', 'e', 'a'])).toEqual(['b', 'c', null]);
    expect(policy.getMountedTabIds()).toEqual(['d', 'e', 'a']);
    expect(policy.touch('d').evictedTabId).toBeNull();
  });

  it('teto do momento fica entre 1 e o máximo', () => {
    expect(new LruViewSlotPolicy(4, () => 99).limit).toBe(4);
    expect(new LruViewSlotPolicy(4, () => 0).limit).toBe(1);
  });
});
