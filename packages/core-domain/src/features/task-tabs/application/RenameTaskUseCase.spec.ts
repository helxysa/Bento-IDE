import { describe, expect, it } from 'vitest';
import { skipFoldersByRepository } from '../domain/SkipFolders';
import { worktreeRequestFor } from '../domain/TabHandoff';
import { type BranchRenameGateway, ownTaskBranches, taskBranchName } from '../domain/TaskRename';
import { TaskTab, type TaskTabCheckout } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { RenameTaskUseCase } from './RenameTaskUseCase';

const ROOT = '/home/dev/loja';

function memoryRepo(failSave: { on: boolean }): TaskTabRepository & { readonly items: Map<string, TaskTab> } {
  const items = new Map<string, TaskTab>();
  const store = async (tabs: ReadonlyArray<TaskTab>) => {
    if (failSave.on) {
      throw new Error('disco cheio');
    }
    tabs.forEach((tab) => items.set(tab.id, tab));
  };
  return {
    items,
    findAll: async () => [...items.values()],
    findByProject: async (projectId) => [...items.values()].filter((tab) => tab.projectId === projectId),
    findById: async (tabId) => items.get(tabId) ?? null,
    save: async (tab) => store([tab]),
    saveMany: store,
    delete: async (tabId) => void items.delete(tabId)
  };
}

function tabWith(id: string, extra: { checkouts?: TaskTabCheckout[]; workspaceDirectory?: string; branchName?: string | null; keepsWorktree?: boolean }) {
  const title = TaskTabTitle.create(`Aba ${id}`);
  if (!title.ok) {
    throw title.error;
  }
  return TaskTab.create({
    id,
    workspaceId: 'ws',
    projectId: 'loja',
    title: title.value,
    index: 1,
    workspaceDirectory: extra.workspaceDirectory ?? ROOT,
    branchName: extra.branchName ?? null,
    isRootTab: extra.checkouts === undefined && extra.branchName === undefined,
    tmuxSessionName: `bento_${id}`,
    portOffset: 0,
    ...(extra.checkouts ? { checkouts: extra.checkouts } : {}),
    ...(extra.keepsWorktree ? { keepsWorktree: true } : {})
  });
}

const API = { repositoryPath: 'api', directory: `${ROOT}/worktrees/login/api`, branchName: 'login', baseBranch: 'main' };
const WEB = { repositoryPath: 'web', directory: `${ROOT}/worktrees/login/web`, branchName: 'login', baseBranch: 'main' };

function harness(failOn?: string) {
  const failSave = { on: false };
  const repo = memoryRepo(failSave);
  const calls: string[] = [];
  const branches: BranchRenameGateway = {
    rename: async (directory, from, to) => {
      if (directory === failOn && to !== 'login') {
        throw new Error('Já existe a branch "ajuste-login".');
      }
      calls.push(`${directory}: ${from} -> ${to}`);
    }
  };
  return { repo, calls, failSave, useCase: new RenameTaskUseCase(repo, branches) };
}

describe('RenameTaskUseCase: nome da aba e branches juntos', () => {
  it('a tag continua no nome da branch', async () => {
    const h = harness();
    const tagged = tabWith('a', { checkouts: [API] });
    tagged.applyTag('feat');
    await h.repo.save(tagged);
    await h.useCase.execute({ tabId: 'a', title: 'ajuste' });
    expect(h.calls).toEqual([`${API.directory}: login -> feat-ajuste`]);
  });

  it('troca a branch em todos os repositórios e o nome; a pasta nunca muda e a aba vizinha acompanha', async () => {
    const h = harness();
    await h.repo.save(tabWith('a', { checkouts: [API, WEB], workspaceDirectory: `${ROOT}/worktrees/login` }));
    await h.repo.save(tabWith('b', { workspaceDirectory: API.directory, branchName: 'login', keepsWorktree: true }));
    const result = await h.useCase.execute({ tabId: 'a', title: 'Ajuste login' });
    expect(result.ok && result.value.title).toBe('Ajuste login');
    expect(h.calls).toEqual([`${API.directory}: login -> ajuste-login`, `${WEB.directory}: login -> ajuste-login`]);
    const saved = h.repo.items.get('a');
    expect(saved?.workspaceDirectory).toBe(`${ROOT}/worktrees/login`);
    expect(saved?.checkouts.map((item) => [item.directory, item.branchName])).toEqual([
      [API.directory, 'ajuste-login'],
      [WEB.directory, 'ajuste-login']
    ]);
    expect(h.repo.items.get('b')?.branchName).toBe('ajuste-login');
  });

  it('um repositório que falha desfaz os que já trocaram e nada é gravado', async () => {
    const h = harness(WEB.directory);
    await h.repo.save(tabWith('a', { checkouts: [API, WEB] }));
    await expect(h.useCase.execute({ tabId: 'a', title: 'ajuste-login' })).rejects.toThrow(/web: Já existe.*Nenhuma branch mudou/);
    expect(h.calls).toEqual([`${API.directory}: login -> ajuste-login`, `${API.directory}: ajuste-login -> login`]);
    expect(h.repo.items.get('a')?.title.value).toBe('Aba a');
  });

  it('falha ao gravar desfaz as branches', async () => {
    const h = harness();
    await h.repo.save(tabWith('a', { checkouts: [API] }));
    h.failSave.on = true;
    await expect(h.useCase.execute({ tabId: 'a', title: 'novo' })).rejects.toThrow('disco cheio');
    expect(h.calls).toEqual([`${API.directory}: login -> novo`, `${API.directory}: novo -> login`]);
  });

  it('aba sem branch própria (raiz ou worktree adotada) recusa: só renomear a aba', async () => {
    const h = harness();
    await h.repo.save(tabWith('raiz', {}));
    await h.repo.save(tabWith('adotada', { workspaceDirectory: '/x', branchName: 'dela', keepsWorktree: true }));
    await expect(h.useCase.execute({ tabId: 'raiz', title: 'x' })).rejects.toThrow(/não tem branch própria/);
    await expect(h.useCase.execute({ tabId: 'adotada', title: 'x' })).rejects.toThrow(/não tem branch própria/);
    expect(h.calls).toEqual([]);
  });

  it('aba antiga de worktree própria troca a branch da pasta da aba', () => {
    const own = ownTaskBranches(tabWith('v', { workspaceDirectory: '/wt/v', branchName: 'bento/v' }));
    expect(own).toEqual([{ repositoryPath: '.', directory: '/wt/v', branchName: 'bento/v' }]);
    expect(taskBranchName('feat/login')).toBe('feat/login');
    expect(taskBranchName('Ajuste do Login!')).toBe('ajuste-do-login');
  });
});

describe('Pastas que a worktree não baixa (sparse checkout)', () => {
  it('desligado por padrão; no repositório único vai como veio, limpo', () => {
    const tab = tabWith('a', {});
    const project = { name: 'Loja', rootPath: ROOT, sharedPaths: [], mainBranches: ['main'] };
    expect(worktreeRequestFor(tab, project, { task: 't' })).not.toHaveProperty('skipFolders');
    expect(worktreeRequestFor(tab, project, { task: 't', skipFolders: ['./app/src/main/jniLibs/'] }).skipFolders).toEqual(['app/src/main/jniLibs']);
  });

  it('na pasta mãe cada pasta vai para o repositório dela; fora deles, ou fora da pasta, é recusada', () => {
    expect([...skipFoldersByRepository(['drone/app/libs', 'api/vendor'], ['api', 'drone'])]).toEqual([
      ['drone', ['app/libs']],
      ['api', ['vendor']]
    ]);
    expect(() => skipFoldersByRepository(['web/x'], ['api'])).toThrow(/não está dentro/);
    expect(() => skipFoldersByRepository(['api/../x'], ['api'])).toThrow(/inválida/);
    expect(() => skipFoldersByRepository(['api/*.so'], ['api'])).toThrow(/inválida/);
  });
});
