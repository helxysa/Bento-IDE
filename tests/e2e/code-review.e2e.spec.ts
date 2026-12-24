import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

const execFileAsync = promisify(execFile);
const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

async function initTempGitProject(rootDir: string): Promise<string> {
  const repoDir = path.join(rootDir, 'projeto-review');
  await fs.mkdir(repoDir, { recursive: true });
  await fs.writeFile(path.join(repoDir, 'a.ts'), 'const a = 1;\nconst b = 2;\n', 'utf-8');
  await fs.writeFile(path.join(repoDir, 'b.ts'), 'export const keep = true;\n', 'utf-8');
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'init', '-b', 'main']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'config', 'user.email', 'dev@bento.local']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'config', 'user.name', 'Bento Dev']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'add', '.']);
  await execFileAsync('/usr/bin/git', ['-C', repoDir, 'commit', '-m', 'init']);
  return repoDir;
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

test.describe('E4 E2E — Card Review (N files changed +X -Y) & Diff Accept/Reject', () => {
  test('exibe contagem exata +X -Y, expande arquivos, aceita 1 e rejeita 1 no disco', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-e4-e2e-'));
    const repoDir = await initTempGitProject(tempRoot);
    const registryPath = path.join(tempRoot, 'registry.json');
    const tabsPath = path.join(tempRoot, 'tabs.json');
    const tmuxSocketPath = path.join(tempRoot, 'tmux', 'bento.sock');

    let app: ElectronApplication | null = null;

    try {
      app = await launchApp({
        BENTO_REGISTRY_PATH: registryPath,
        BENTO_TABS_PATH: tabsPath,
        BENTO_TMUX_SOCKET: tmuxSocketPath
      });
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
      await expect(page.getByTestId('review-total-deletions')).toHaveText('-1');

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
      if (app) {
        await app
          .evaluate(({ app: electronApp }) => setImmediate(() => electronApp.quit()))
          .catch(() => undefined);
      }
      await execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'kill-server']).catch(
        () => undefined
      );
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
