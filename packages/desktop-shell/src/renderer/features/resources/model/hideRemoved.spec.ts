import { type ProjectResourcesDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { HIDE_REMOVED_MS, hideRemoved } from './hideRemoved';

const resources = {
  reclaim: [{ id: 'volume:pg_old' }, { id: 'image:x' }],
  worktrees: [{ directory: '/p/worktrees/a' }, { directory: '/p' }],
  docker: { available: true, groups: [], images: [], alerts: [], volumes: [{ name: 'pg_old' }, { name: 'pg' }] }
} as unknown as ProjectResourcesDto;

describe('hideRemoved', () => {
  it('o que foi apagado some na hora (item a liberar, worktree e volume), sem esperar a releitura', () => {
    const removed = new Map([['volume:pg_old', 1000], ['/p/worktrees/a', 1000], ['pg_old', 1000]]);
    const shown = hideRemoved(resources, removed, 2000);
    expect(shown.reclaim.map((item) => item.id)).toEqual(['image:x']);
    expect(shown.worktrees.map((item) => item.directory)).toEqual(['/p']);
    expect(shown.docker.volumes.map((item) => item.name)).toEqual(['pg']);
  });

  it('passado o prazo, o item volta se ainda existir; sem nada apagado, a leitura passa igual', () => {
    expect(hideRemoved(resources, new Map([['pg_old', 0]]), HIDE_REMOVED_MS).docker.volumes).toHaveLength(2);
    expect(hideRemoved(resources, new Map(), 5)).toBe(resources);
  });
});
