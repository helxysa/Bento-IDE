import fs from 'node:fs/promises';
import path from 'node:path';
import {
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test';
import { closeBento, hasSession, initRepo, launchBento, testFolder } from './bento';
import { createWorktree, ideMcpOf } from './ideMcp';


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
  await initRepo(repoDir);
  return repoDir;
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

test.describe('E2 E2E — Abas estilo tmux, Pool LRU & Proteção Dirty', () => {
  test('abre 7 abas na mesma pasta, mantém a sessão viva na hibernação e protege aba com worktree suja', async () => {
    const tempRoot = await testFolder();
    const repoDir = await initTempGitProject(tempRoot);
    const tabsPath = path.join(tempRoot, 'tabs.json');
    const mcpDir = path.join(tempRoot, 'mcp');

    let app: ElectronApplication | null = null;

    try {
      app = await launchBento(tempRoot);
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');

      await createFalconAndOpenIde(app, page, repoDir);

      // Abrir as Abas 2 a 7: com no máximo 6 views vivas, a Aba 1 hiberna
      for (const tabIndex of [2, 3, 4, 5, 6, 7]) {
        await page.getByTestId('new-task-tab-button').click();
        await expect(page.getByTestId(`task-tab-${tabIndex}`)).toBeVisible();
      }

      const readTabs = async () => (JSON.parse(await fs.readFile(tabsPath, 'utf-8')) as { tabs: PersistedTab[] }).tabs;
      await expect.poll(async () => (await readTabs()).find((t) => t.index === 1)?.status).toBe('hibernated');
      const tabs = await readTabs();
      expect(tabs).toHaveLength(7);
      // O "+" nunca cria worktree (R66)
      expect(tabs.map((t) => t.workspaceDirectory)).toEqual(tabs.map(() => repoDir));
      const tab1 = tabs.find((t) => t.index === 1)!;
      const tab2 = tabs.find((t) => t.index === 2)!;

      // AC-E2.3: Sessão da Aba 1 continua viva mesmo após hibernar visualmente
      expect(await hasSession(tempRoot, tab1.tmuxSessionName)).toBe(true);

      // AC-E2.2: .env copiado na worktree criada pelo Claude da Aba 2 + edição isolada sem afetar o projeto
      await page.getByTestId('task-tab-2').click();
      await page.getByTestId('toggle-claude-cli-button').click();
      const worktree = await createWorktree(await ideMcpOf(mcpDir, tab2.id), 'aba-suja');
      expect(await fs.readFile(path.join(worktree, '.env'), 'utf-8')).toBe('APP_ENV=local\n');
      await fs.writeFile(path.join(worktree, 'README.md'), '# Editado na Aba 2\n', 'utf-8');

      // AC-E2.4: Fechar Aba 2 suja exibe confirmação antes de remover a worktree
      await page.getByTestId('close-tab-2').click();
      await expect(page.getByTestId('confirm-dialog-submit')).toBeVisible();
      expect(await fs.readFile(path.join(worktree, 'README.md'), 'utf-8')).toBe('# Editado na Aba 2\n');
      await page.getByTestId('confirm-dialog-submit').click();
      await expect(page.getByTestId('task-tab-2')).toHaveCount(0);
      for (const session of [tab2.tmuxSessionName, `${tab2.tmuxSessionName}_claude`]) {
        await expect.poll(() => hasSession(tempRoot, session)).toBe(false);
      }
      await expect.poll(() => fs.access(worktree).then(() => true, () => false)).toBe(false);
      expect(await fs.readFile(path.join(repoDir, 'README.md'), 'utf-8')).toBe('# Original\n');
    } finally {
      await closeBento(app, tempRoot);
    }
  });
});
