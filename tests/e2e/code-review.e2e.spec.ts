import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import { closeBento, initRepo, launchBento, testFolder } from './bento';


async function initTempGitProject(rootDir: string): Promise<string> {
  const repoDir = path.join(rootDir, 'projeto-review');
  await fs.mkdir(repoDir, { recursive: true });
  await fs.writeFile(path.join(repoDir, 'a.ts'), 'const a = 1;\nconst b = 2;\n', 'utf-8');
  await fs.writeFile(path.join(repoDir, 'b.ts'), 'export const keep = true;\n', 'utf-8');
  await initRepo(repoDir);
  return repoDir;
}

test.describe('E4 E2E — Card Review (N files changed +X -Y) & Diff Accept/Reject', () => {
  test('exibe contagem exata +X -Y, expande arquivos, aceita 1 e rejeita 1 no disco', async () => {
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
      await page.getByTestId('project-pill-projeto-review').click();
      await expect(page.getByTestId('task-tab-1')).toBeVisible({ timeout: 30_000 });

      // Alterar 2 arquivos reais no disco: a.ts (+2 -1) e novo.ts (+2 -0)
      await fs.writeFile(
        path.join(repoDir, 'a.ts'),
        'const a = 1;\nconst b = 20;\nconst c = 30;\n',
        'utf-8'
      );
      await fs.writeFile(path.join(repoDir, 'novo.ts'), 'export const x = 1;\nexport const y = 2;\n', 'utf-8');

      await expect(page.getByTestId('files-changed-review-card')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('review-total-additions')).toHaveText('+4');
      await expect(page.getByTestId('review-total-deletions')).toHaveText('−1');

      await page.getByTestId('review-card-expand-button').click();
      await expect(page.getByTestId('review-file-item-a.ts')).toBeVisible();
      await expect(page.getByTestId('review-file-item-novo.ts')).toBeVisible();

      await page.getByTestId('review-card-open-button').click();
      await expect(page.getByTestId('diff-review-modal')).toBeVisible();

      await page.getByTestId('diff-sidebar-file-a.ts').click();
      await page.getByTestId('diff-accept-file-button').click();

      await page.getByTestId('diff-sidebar-file-novo.ts').click();
      await page.getByTestId('diff-reject-file-button').click();

      await expect(page.getByTestId('diff-review-modal')).toHaveCount(0);
      expect(await fs.readFile(path.join(repoDir, 'a.ts'), 'utf-8')).toContain('const c = 30;');
      await expect(fs.access(path.join(repoDir, 'novo.ts'))).rejects.toThrow();
    } finally {
      await closeBento(app, tempRoot);
    }
  });
});
