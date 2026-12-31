import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { closeBento, git, initRepo, launchBento, testFolder } from './bento';
import { createWorktree, ideMcpOf } from './ideMcp';

async function projectWithBranches(root: string): Promise<string> {
  const repo = path.join(root, 'projeto-falcon');
  await fs.mkdir(repo, { recursive: true });
  await fs.writeFile(path.join(repo, 'README.md'), 'main\n');
  await initRepo(repo);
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

test.describe('Branches principais e pastas compartilhadas', () => {
  test('lista todas as branches, salva a escolha e a worktree da aba nasce a partir dela', async () => {
    const root = await testFolder();
    const repo = await projectWithBranches(root);
    const tabsPath = path.join(root, 'tabs.json');
    const mcpDir = path.join(root, 'mcp');
    const app = await launchBento(root);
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
      await closeBento(app, root);
    }
  });
});
