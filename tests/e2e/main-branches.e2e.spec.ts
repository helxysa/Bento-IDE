import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { createWorktree, ideMcpOf } from './ideMcp';

const run = promisify(execFile);
const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

async function git(cwd: string, ...args: string[]): Promise<void> {
  await run('/usr/bin/git', ['-C', cwd, '-c', 'user.email=d@b.l', '-c', 'user.name=d', ...args]);
}

async function initRepo(root: string): Promise<string> {
  const repo = path.join(root, 'projeto-falcon');
  await fs.mkdir(repo, { recursive: true });
  await fs.writeFile(path.join(repo, 'README.md'), 'main\n');
  await git(repo, 'init', '-b', 'main');
  await git(repo, 'add', '.');
  await git(repo, 'commit', '-m', 'init');
  await git(repo, 'checkout', '-b', 'homologacao');
  await fs.writeFile(path.join(repo, 'so-na-homologacao.txt'), 'h\n');
  await git(repo, 'add', '.');
  await git(repo, 'commit', '-m', 'homolog');
  await git(repo, 'checkout', 'main');
  await fs.mkdir(path.join(repo, 'docs-extra'), { recursive: true });
  await fs.writeFile(path.join(repo, 'docs-extra', 'guia.md'), 'guia\n');
  await fs.mkdir(path.join(repo, '.claude', 'skills', 'fluxo-desenvolvimento'), { recursive: true });
  await fs.writeFile(path.join(repo, '.claude', 'skills', 'fluxo-desenvolvimento', 'SKILL.md'), 'skill\n');
  await fs.writeFile(path.join(repo, '.git', 'info', 'exclude'), '.claude/\n', { flag: 'a' });
  return repo;
}

function launch(env: Record<string, string>): Promise<ElectronApplication> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k !== 'ELECTRON_RUN_AS_NODE' && v !== undefined) clean[k] = v;
  }
  return electron.launch({
    args: ['--no-sandbox', '--ozone-platform-hint=auto', MAIN_ENTRY],
    env: { ...clean, ...env }
  });
}

test.describe('Branches principais e pastas compartilhadas', () => {
  test('lista todas as branches, salva a escolha e a worktree da aba nasce a partir dela', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-branches-e2e-'));
    const repo = await initRepo(root);
    const tabsPath = path.join(root, 'tabs.json');
    const mcpDir = path.join(root, 'mcp');
    const app = await launch({
      BENTO_REGISTRY_PATH: path.join(root, 'registry.json'),
      BENTO_TABS_PATH: tabsPath,
      BENTO_WORKTREES_DIR: path.join(root, 'worktrees'),
      BENTO_TMUX_SOCKET: path.join(root, 'tmux', 'bento.sock'),
      BENTO_MCP_DIR: mcpDir
    });
    try {
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await page.getByTestId('new-workspace-button').click();
      await page.getByTestId('workspace-name-input').fill('Falcon');
      await page.getByTestId('create-workspace-submit').click();
      await app.evaluate(({ dialog }, target) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
      }, repo);
      await page.getByTestId('attach-project-Falcon').click();

      await expect(page.getByTestId('main-branch-option-main')).toBeVisible();
      await page.getByTestId('main-branches-search').fill('homolog');
      await expect(page.getByTestId('main-branch-option-main')).toHaveCount(0);
      await page.getByTestId('main-branches-search').fill('');
      await expect(page.getByTestId('main-branch-option-homologacao')).toBeVisible();
      await page.getByTestId('main-branch-option-homologacao').check();
      await app.evaluate(({ dialog }, target) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
      }, path.join(repo, 'docs-extra'));
      await expect(page.getByTestId('shared-auto-.claude/skills')).toBeVisible();
      await page.getByTestId('shared-path-add').click();
      await expect(page.getByTestId('shared-path-option-docs-extra')).toBeChecked();
      await page.getByTestId('main-branches-save').click(); 

      await page.getByTestId('project-pill-projeto-falcon').click();
      await expect(page.getByTestId('task-tab-1')).toBeVisible({ timeout: 30_000 });

      await page.getByTestId('new-task-tab-button').click();
      await expect(page.getByTestId('new-tab-from-homologacao')).toBeVisible();
      const reachable = await page.getByTestId('new-tab-from-homologacao').evaluate((el) => {
        const box = el.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return top !== null && el.contains(top);
      });
      expect(reachable).toBe(true);
      await page.getByTestId('new-tab-from-homologacao').click();

      // O "+" nunca cria worktree (R66): a aba abre na pasta do projeto e guarda a branch escolhida
      const readTab2 = async () => {
        const file = JSON.parse(await fs.readFile(tabsPath, 'utf-8')) as {
          tabs: { id: string; index: number; workspaceDirectory: string; baseBranch: string | null }[];
        };
        return file.tabs.find((t) => t.index === 2) ?? null;
      };
      await expect.poll(readTab2, { timeout: 15_000 }).toMatchObject({ workspaceDirectory: repo, baseBranch: 'homologacao' });

      // A worktree é criada pelo Claude da aba e sai dessa branch
      await page.getByTestId('toggle-claude-cli-button').click();
      const tab2Dir = await createWorktree(await ideMcpOf(mcpDir, (await readTab2())!.id), 'minha-tarefa');
      await expect(fs.stat(path.join(tab2Dir, 'so-na-homologacao.txt'))).resolves.toBeTruthy();
      await expect(page.getByTestId('active-tab-origin')).toHaveText('homologacao → minha-tarefa');

      // skills do Claude vão sempre; pasta escolhida também
      const skillLink = path.join(tab2Dir, '.claude', 'skills', 'fluxo-desenvolvimento');
      expect(await fs.readFile(path.join(skillLink, 'SKILL.md'), 'utf-8')).toBe('skill\n');
      const extraLink = path.join(tab2Dir, 'docs-extra');
      expect((await fs.lstat(extraLink)).isSymbolicLink()).toBe(true);

      // aba que não abre: o motivo fica na barra depois que o editor volta, e some sozinho
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('bento:task-tabs:open');
        ipcMain.handle('bento:task-tabs:open', () => ({ ok: false, error: { code: 'TESTE', message: 'O terminal não abriu.' } }));
      });
      await page.getByTestId('new-task-tab-button').click();
      await page.getByTestId('new-tab-from-homologacao').click();
      const openError = page.getByTestId('open-tab-error');
      await expect(openError).toContainText('O terminal não abriu.');
      await page.waitForTimeout(1_000);
      await expect(openError).toBeVisible();
      await expect(openError).toHaveCount(0, { timeout: 10_000 });

      // desmarcar: aviso aparece e, ao salvar, sai de todas as worktrees
      await page.getByTestId('back-to-overview-button').click();
      await page.getByTestId('configure-branches-projeto-falcon').click();
      await page.getByTestId('shared-path-option-docs-extra').uncheck();
      await expect(page.getByTestId('shared-removal-warning')).toContainText('docs-extra');
      await page.getByTestId('main-branches-save').click();
      await expect
        .poll(() => fs.lstat(extraLink).then(() => true, () => false), { timeout: 10_000 })
        .toBe(false);
      expect(await fs.readFile(path.join(repo, 'docs-extra', 'guia.md'), 'utf-8')).toBe('guia\n');
    } finally {
      await app
        .evaluate(({ app: electronApp }) => {
          setImmediate(() => electronApp.quit());
        })
        .catch(() => undefined);
      await run('/usr/bin/tmux', ['-S', path.join(root, 'tmux', 'bento.sock'), 'kill-server']).catch(
        () => undefined
      );
      await fs.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    }
  });
});
