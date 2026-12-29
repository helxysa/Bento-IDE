import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import { claudeLaunches, closeBento, initRepo, launchBento, testFolder } from './bento';


async function initTempGitProject(rootDir: string): Promise<string> {
  const repoDir = path.join(rootDir, 'projeto-ux');
  await fs.mkdir(repoDir, { recursive: true });
  await fs.writeFile(path.join(repoDir, 'a.ts'), 'const a = 1;\nconst b = 2;\n', 'utf-8');
  await initRepo(repoDir);
  return repoDir;
}

test.describe('E5 E2E — Antigravity UX (Start Discussion & Batch Review)', () => {
  test('abre Start Discussion no gutter +, resolve 1 e envia o Batch Review ao Claude da aba', async () => {
    const tempRoot = await testFolder();
    const repoDir = await initTempGitProject(tempRoot);
    let app: ElectronApplication | null = null;

    try {
      app = await launchBento(tempRoot);
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');

      await page.getByTestId('new-workspace-button').click();
      await page.getByTestId('workspace-name-input').fill('Falcon');
      await page.getByTestId('create-workspace-submit').click();

      await app.evaluate(({ dialog }, targetPath) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetPath] });
      }, repoDir);
      await page.getByTestId('attach-project-Falcon').click();
      await page.getByTestId('main-branches-skip').click({ timeout: 3_000 }).catch(() => undefined);
      await page.getByTestId('project-pill-projeto-ux').click();
      await expect(page.getByTestId('task-tab-1')).toBeVisible({ timeout: 30_000 });

      await fs.writeFile(
        path.join(repoDir, 'a.ts'),
        'const a = 1;\nconst b = 20;\nconst c = 30;\n',
        'utf-8'
      );
      await expect(page.getByTestId('files-changed-review-card')).toBeVisible({ timeout: 10_000 });
      await page.getByTestId('review-card-open-button').click();
      await expect(page.getByTestId('diff-review-modal')).toBeVisible();

      // AC-E5.3: Start Discussion no gutter '+' em 2 linhas, resolver 1 e disparar Batch Review
      await page.getByTestId('gutter-discuss-line-2').first().click();
      await page.getByTestId('inline-discussion-input').fill('Extrair constante b');
      await page.getByTestId('inline-discussion-submit').click();
      await expect(page.getByTestId('discussion-thread-2')).toBeVisible();

      await page.getByTestId('gutter-discuss-line-3').first().click();
      await page.getByTestId('inline-discussion-input').fill('Checar tipo de c');
      await page.getByTestId('inline-discussion-submit').click();
      await page.getByTestId('discussion-resolve-3').click();

      await page.getByTestId('diff-batch-review-button').click();
      await expect(page.getByTestId('diff-review-modal')).toHaveCount(0);
      // O Claude da aba nasce já com os comentários abertos; o resolvido não vai.
      await expect.poll(() => claudeLaunches(tempRoot), { timeout: 15_000 }).toContain('Extrair constante b');
      expect(await claudeLaunches(tempRoot)).not.toContain('Checar tipo de c');
    } finally {
      await closeBento(app, tempRoot);
    }
  });
});
