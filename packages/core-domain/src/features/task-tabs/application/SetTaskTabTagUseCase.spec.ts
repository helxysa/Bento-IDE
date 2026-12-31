import { describe, expect, it } from 'vitest';
import { LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { OpenTaskTabUseCase } from './OpenTaskTabUseCase';
import { SetTaskTabTagUseCase } from './SetTaskTabTagUseCase';

class InMemoryTaskTabRepository implements TaskTabRepository {
  private readonly items = new Map<string, TaskTab>();
  public findAll = async (): Promise<ReadonlyArray<TaskTab>> => [...this.items.values()];
  public findByProject = async (projectId: string): Promise<ReadonlyArray<TaskTab>> => [...this.items.values()].filter((tab) => tab.projectId === projectId);
  public findById = async (tabId: string): Promise<TaskTab | null> => this.items.get(tabId) ?? null;
  public save = async (tab: TaskTab): Promise<void> => void this.items.set(tab.id, tab);
  public saveMany = async (tabs: ReadonlyArray<TaskTab>): Promise<void> => tabs.forEach((tab) => this.items.set(tab.id, tab));
  public delete = async (tabId: string): Promise<void> => void this.items.delete(tabId);
}

describe('abrir aba com tag', () => {
  it('a aba já nasce com ela', async () => {
    const terminal = { ensureSession: async () => undefined } as never;
    const open = new OpenTaskTabUseCase(new InMemoryTaskTabRepository(), { terminal }, new LruViewSlotPolicy(3), { next: () => 'abcd-1' });
    const opened = await open.execute({ workspaceId: 'w', projectId: 'p', projectName: 'loja', projectRootPath: '/p', title: 'login', tag: 'feat' });
    expect(opened.ok && [opened.value.activeTab.tag, opened.value.activeTab.title]).toEqual(['feat', 'login']);
  });
});

describe('SetTaskTabTagUseCase', () => {
  const tabIn = async (repository: InMemoryTaskTabRepository) => {
    const title = TaskTabTitle.create('feat: x');
    if (!title.ok) {
      throw title.error;
    }
    await repository.save(TaskTab.create({ id: 't1', workspaceId: 'w', projectId: 'p', title: title.value, index: 1, workspaceDirectory: '/p', branchName: null, isRootTab: true, tmuxSessionName: 's', portOffset: 0 }));
  };

  it('grava tag e nome juntos e tira a tag com null', async () => {
    const repository = new InMemoryTaskTabRepository();
    await tabIn(repository);
    const useCase = new SetTaskTabTagUseCase(repository);
    const tagged = await useCase.execute({ tabId: 't1', tag: 'feat', title: 'x' });
    expect(tagged.ok && [tagged.value.tag, tagged.value.title]).toEqual(['feat', 'x']);
    const cleared = await useCase.execute({ tabId: 't1', tag: null });
    expect(cleared.ok && 'tag' in cleared.value).toBe(false);
  });

  it('tag inválida devolve erro e mantém a que estava', async () => {
    const repository = new InMemoryTaskTabRepository();
    await tabIn(repository);
    const useCase = new SetTaskTabTagUseCase(repository);
    await useCase.execute({ tabId: 't1', tag: 'feat' });
    expect((await useCase.execute({ tabId: 't1', tag: '[]:' })).ok).toBe(false);
    expect((await repository.findById('t1'))?.tag).toBe('feat');
  });

  it('aba que não existe devolve erro', async () => {
    const result = await new SetTaskTabTagUseCase(new InMemoryTaskTabRepository()).execute({ tabId: 'x', tag: 'feat' });
    expect(result.ok).toBe(false);
  });
});
