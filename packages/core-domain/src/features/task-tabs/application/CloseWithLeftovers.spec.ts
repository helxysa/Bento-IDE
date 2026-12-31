import { describe, expect, it } from 'vitest';
import { LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type WorktreeGateway } from '../domain/WorktreeGateway';
import { CloseTaskTabUseCase } from './CloseTaskTabUseCase';

const DIRECTORY = '/p/worktrees/srv';

function harness() {
  const title = TaskTabTitle.create('Login');
  if (!title.ok) {
    throw title.error;
  }
  const tab = TaskTab.create({ id: 't', workspaceId: 'w', projectId: 'p', title: title.value, index: 1, workspaceDirectory: DIRECTORY, branchName: null, isRootTab: true, tmuxSessionName: 'bento_t', portOffset: 0 });
  tab.addCheckouts([{ repositoryPath: '.', directory: DIRECTORY, branchName: 'srv', baseBranch: 'main' }]);
  const steps: string[] = [];
  const repository = { findById: async () => tab, findByProject: async () => [], delete: async () => undefined } as unknown as TaskTabRepository;
  const close = new CloseTaskTabUseCase(
    repository,
    {
      worktree: { hasUncommittedChanges: async () => true, remove: async () => void steps.push('worktree') } as unknown as WorktreeGateway,
      terminal: { listSessions: async () => [], killSession: async () => void steps.push('tmux') } as unknown as TerminalSessionGateway,
      leftovers: { stop: async () => void steps.push('servidores') }
    },
    new LruViewSlotPolicy(3)
  );
  return { close, steps };
}

describe('fechar a aba desligando servidores', () => {
  const choice = { ticket: 'l1', pids: [42] };

  it('desliga depois do tmux e antes de apagar a worktree', async () => {
    const { close, steps } = harness();
    await close.execute({ tabId: 't', force: true, leftovers: choice });
    expect(steps).toEqual(['tmux', 'tmux', 'servidores', 'worktree']);
  });

  it('fechamento barrado pela worktree suja não desliga nada', async () => {
    const { close, steps } = harness();
    expect((await close.execute({ tabId: 't', leftovers: choice })).ok).toBe(false);
    expect(steps).toEqual([]);
  });
});
