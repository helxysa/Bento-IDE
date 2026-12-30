import { mkdtemp, rm, symlink, mkdir, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ExplorerScopeIpcController } from './ExplorerScopeIpcController';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));

describe('ExplorerScopeIpcController', () => {
  let folder = '';
  let real = '';
  let link = '';

  beforeAll(async () => {
    folder = await realpath(await mkdtemp(path.join(tmpdir(), 'bento-scope-')));
    real = path.join(folder, 'mae');
    link = path.join(folder, 'atalho');
    await mkdir(real);
    // Junction no Windows (não exige administrador); no Linux o tipo é ignorado.
    await symlink(real, link, 'junction');
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  });

  const controller = () =>
    new ExplorerScopeIpcController({
      tabIdForWebContents: (id) => (id === 1 ? 'tab' : null),
      tabs: {
        findById: async () =>
          ({
            workspaceId: 'w',
            projectId: 'p',
            isRootTab: true,
            workspaceDirectory: link,
            repositories: [{ repositoryPath: 'api', baseBranch: null }],
            checkouts: [{ repositoryPath: 'api', directory: path.join(real, 'worktrees/x/api'), branchName: 'x', baseBranch: null }]
          }) as never
      },
      projects: { locate: async () => ({ name: 'p', rootPath: link, sharedPaths: ['docs'], mainBranches: [] }) }
    });

  it('mostra a worktree da aba mesmo com a pasta do projeto por symlink', async () => {
    expect(await controller().scopeOf(1)).toEqual(['api', 'docs', 'worktrees/x/api', '.claude']);
  });

  it('view desconhecida mostra tudo', async () => {
    expect(await controller().scopeOf(2)).toBeNull();
  });
});
