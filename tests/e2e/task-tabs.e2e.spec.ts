import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test';

const execFileAsync = promisify(execFile);
const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

interface PersistedTab {
  readonly id: string;
  readonly index: number;
  readonly status: 'active' | 'background' | 'hibernated';
  readonly workspaceDirectory: string;
  readonly branchName: string | null;
  readonly isRootTab: boolean;
  readonly tmuxSessionName: string;
}

async function initTempGitProject(rootDir: string): Promise<string> {
  const repoDir = path.join(rootDir, 'projeto-falcon');
  await fs.mkdir(path.join(repoDir, 'node_modules', 'demo'), { recursive: true });
  await fs.writeFile(path.join(repoDir, 'README.md'), '# Original\n', 'utf-8');
  await fs.writeFile(path.join(repoDir, '.env'), 'APP_ENV=local\n', 'utf-8');
  await fs.writeFile(path.join(repoDir, '.gitignore'), '.env*\nnode_modules/\n', 'utf-8');

  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'init', '-b', 'main']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'config', 'user.email', 'dev@bento.local']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'config', 'user.name', 'Bento Dev']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'add', 'README.md', '.gitignore']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'commit', '-m', 'init']);
  return repoDir;
}

async function hasTmuxSession(socketPath: string, sessionName: string): Promise<boolean> {
  try {
    await execFileAsync('/usr/bin/tmux', ['-S', socketPath, 'has-session', '-t', sessionName]);
    return true;
  } catch {
    return false;
  }
}

async function launchApp(envOverrides: Record<string, string>): Promise<ElectronApplication> {
  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key !== 'ELECTRON_RUN_AS_NODE' && value !== undefined) {
      cleanEnv[key] = value;
    }
  }
  Object.assign(cleanEnv, envOverrides);

  return electron.launch({
    args: ['--no-sandbox', '--ozone-platform-hint=auto', MAIN_ENTRY],
    env: cleanEnv
  });
}

async function createFalconAndOpenIde(
  app: ElectronApplication,
  page: Page,
  repoDir: string
): Promise<void> {
  await page.getByTestId('new-workspace-button').click();
  await page.getByTestId('workspace-name-input').fill('Falcon');
  await page.getByTestId('create-workspace-submit').click();

  await app.evaluate(({ dialog }, targetPath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetPath] });
  }, repoDir);
  await page.getByTestId('attach-project-Falcon').click();
  await page.getByTestId('main-branches-skip').click({ timeout: 3_000 }).catch(() => undefined);
  await page.getByTestId('project-pill-projeto-falcon').click();
  await expect(page.getByTestId('task-tab-1')).toBeVisible({ timeout: 30_000 });
}

test.describe('E2 E2E — Abas estilo tmux, Smart Worktree, Pool LRU & Proteção Dirty', () => {
  test('abre 4 abas com worktree isolado, mantém tmux vivo na hibernação e protege aba suja', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-e2-e2e-'));
    const repoDir = await initTempGitProject(tempRoot);
    const registryPath = path.join(tempRoot, 'registry.json');
    const tabsPath = path.join(tempRoot, 'tabs.json');
    const worktreesDir = path.join(tempRoot, 'worktrees');
    const tmuxSocketPath = path.join(tempRoot, 'tmux', 'bento.sock');

    let app: ElectronApplication | null = null;
    const tabsToCleanup: PersistedTab[] = [];

    try {
      app = await launchApp({
        BENTO_REGISTRY_PATH: registryPath,
        BENTO_TABS_PATH: tabsPath,
        BENTO_WORKTREES_DIR: worktreesDir,
        BENTO_TMUX_SOCKET: tmuxSocketPath
      });
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');

      await createFalconAndOpenIde(app, page, repoDir);

      // Abrir Abas 2, 3 e 4 (total 4 abas -> Aba 1 hiberna no LRU=3)
      for (const tabIndex of [2, 3, 4]) {
        await page.getByTestId('new-task-tab-button').click();
        await expect(page.getByTestId(`task-tab-${tabIndex}`)).toBeVisible();
      }

      const tabsFile = JSON.parse(await fs.readFile(tabsPath, 'utf-8')) as {
        tabs: PersistedTab[];
      };
      tabsToCleanup.push(...tabsFile.tabs);

      expect(tabsFile.tabs).toHaveLength(4);
      const tab1 = tabsFile.tabs.find((t) => t.index === 1)!;
      const tab2 = tabsFile.tabs.find((t) => t.index === 2)!;
      expect(tab1.isRootTab).toBe(true);
      expect(tab1.status).toBe('hibernated');
      expect(tab2.isRootTab).toBe(false);
      expect(tab2.branchName).toContain('bento/');

      // AC-E2.3: Sessão tmux da Aba 1 continua viva mesmo após hibernar visualmente
      expect(await hasTmuxSession(tmuxSocketPath, tab1.tmuxSessionName)).toBe(true);

      // AC-E2.2: .env copiado no worktree da Aba 2 + edição isolada sem afetar Aba 1
      expect(await fs.readFile(path.join(tab2.workspaceDirectory, '.env'), 'utf-8')).toBe(
        'APP_ENV=local\n'
      );
      await fs.writeFile(
        path.join(tab2.workspaceDirectory, 'README.md'),
        '# Editado na Aba 2\n',
        'utf-8'
      );
      expect(await fs.readFile(path.join(repoDir, 'README.md'), 'utf-8')).toBe('# Original\n');

      // AC-E2.4: Fechar Aba 2 suja exibe confirmação antes de remover worktree
      await page.getByTestId('close-tab-2').click();
      await expect(page.getByTestId('confirm-dialog-submit')).toBeVisible();
      await page.getByTestId('confirm-dialog-submit').click();
      await expect(page.getByTestId('task-tab-2')).toHaveCount(0);
      expect(await hasTmuxSession(tmuxSocketPath, tab2.tmuxSessionName)).toBe(false);
    } finally {
      if (app) {
        await app
          .evaluate(({ app: electronApp }) => {
            setImmediate(() => electronApp.quit());
          })
          .catch(() => undefined);
        await new Promise<void>((resolve) => {
          const proc = app?.process();
          if (!proc || proc.exitCode !== null) {
            resolve();
            return;
          }
          const timer = setTimeout(() => {
            proc.kill('SIGKILL');
            resolve();
          }, 3000);
          proc.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
      for (const tab of tabsToCleanup) {
        await execFileAsync('/usr/bin/tmux', [
          '-S',
          tmuxSocketPath,
          'kill-session',
          '-t',
          tab.tmuxSessionName
        ]).catch(() => undefined);
      }
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
