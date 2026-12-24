import { type ReclaimItemDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { reclaimConfirmation } from './reclaimConfirmation';
import { reclaimableBytes } from './ReclaimSection';

const item = (extra: Partial<ReclaimItemDto>): ReclaimItemDto => ({ id: 'x', scope: 'project', tag: 'safe', title: 'pgdata ×3', detail: null, sizeBytes: 100, action: null, ...extra });

describe('O que dá para liberar (tela)', () => {
  it('confirmação diz o que sai e avisa quando apaga dados de volume', () => {
    const calls: string[] = [];
    const confirmation = reclaimConfirmation(
      item({ action: { kind: 'remove-docker', containers: ['db3'], volumes: ['aba3_pgdata'], images: [], buildCache: false } }),
      () => calls.push('ok')
    );
    expect(confirmation.description).toBe('Containers parados apagados: db3. Volumes apagados: aba3_pgdata.');
    expect(confirmation.warning).toContain('apagados de vez');
    confirmation.onConfirm();
    expect(calls).toEqual(['ok']);
  });

  it('worktree e cache de build: sem aviso de dados', () => {
    expect(reclaimConfirmation(item({ action: { kind: 'worktree', directory: '/p/w' } }), () => undefined).description).toContain('branch continua');
    const cache = reclaimConfirmation(item({ action: { kind: 'remove-docker', containers: [], volumes: [], images: [], buildCache: true } }), () => undefined);
    expect(cache.warning).toBeNull();
    expect(cache.description).toContain('Cache de build');
  });

  it('soma só o que tem ação e não está em uso', () => {
    const action = { kind: 'worktree' as const, directory: '/p/w' };
    expect(reclaimableBytes([item({ action }), item({ action, tag: 'check', sizeBytes: 50 }), item({ tag: 'in-use', sizeBytes: 999 }), item({ sizeBytes: 7 })])).toBe(150);
  });
});
