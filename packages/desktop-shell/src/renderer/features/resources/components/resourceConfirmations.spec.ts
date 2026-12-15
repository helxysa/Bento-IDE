import { describe, expect, it } from 'vitest';
import { volumeConfirmation, worktreeConfirmation } from './resourceConfirmations';

const worktree = { directory: '/p/worktrees/a', label: 'worktrees/a', isRoot: false, branchName: 'bento/a', tabTitles: [], dirty: false, diskBytes: null, memoryBytes: 0 };

describe('confirmações da tela Recursos', () => {
  it('worktree limpa: sem aviso e sem force', () => {
    const calls: boolean[] = [];
    const confirmation = worktreeConfirmation(worktree, (force) => calls.push(force));
    expect(confirmation.warning).toBeNull();
    expect(confirmation.description).toContain('bento/a');
    confirmation.onConfirm();
    expect(calls).toEqual([false]);
  });

  it('worktree suja: avisa que as alterações se perdem e manda force', () => {
    const calls: boolean[] = [];
    const confirmation = worktreeConfirmation({ ...worktree, dirty: true }, (force) => calls.push(force));
    expect(confirmation.warning).toContain('não commitadas');
    expect(confirmation.confirmLabel).toBe('Apagar mesmo assim');
    confirmation.onConfirm();
    expect(calls).toEqual([true]);
  });

  it('volume: confirma com o nome', () => {
    let removed = false;
    const confirmation = volumeConfirmation({ name: 'dados', sizeBytes: 1, inUse: false, inUseByRunning: false }, () => {
      removed = true;
    });
    expect(confirmation.target).toBe('dados');
    confirmation.onConfirm();
    expect(removed).toBe(true);
  });
});
