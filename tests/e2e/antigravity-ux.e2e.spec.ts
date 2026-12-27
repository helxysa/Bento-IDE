import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

const execFileAsync = promisify(execFile);
const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

async function initTempGitProject(rootDir: string): Promise<string> {
  const repoDir = path.join(rootDir, 'projeto-ux');
  await fs.mkdir(repoDir, { recursive: true });
  await fs.writeFile(path.join(repoDir, 'a.ts'), 'const a = 1;\nconst b = 2;\n', 'utf-8');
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

test.describe('E5 E2E — Antigravity UX (Start Discussion & Batch Review)', () => {
  test('abre Start Discussion no gutter +, resolve 1 e envia o Batch Review ao Claude da aba', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-e5-e2e-'));
    const repoDir = await initTempGitProject(tempRoot);
    const registryPath = path.join(tempRoot, 'registry.json');
    const tabsPath = path.join(tempRoot, 'tabs.json');
    const tmuxSocketPath = path.join(tempRoot, 'tmux', 'bento.sock');

    let app: ElectronApplication | null = null;

    try {
      app = await launchApp({
        BENTO_REGISTRY_PATH: registryPath,
        BENTO_TABS_PATH: tabsPath,
        BENTO_TMUX_SOCKET: tmuxSocketPath,
        BENTO_CLAUDE_ACCOUNTS_PATH: path.join(tempRoot, 'claude-accounts.json'),
        BENTO_VAULT_PATH: path.join(tempRoot, 'vault.json')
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
      const claudeCommands = async () =>
        (await execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'list-panes', '-a', '-F', '#{session_name} #{pane_start_command}']).catch(() => ({ stdout: '' }))).stdout;
      await expect.poll(claudeCommands, { timeout: 15_000 }).toMatch(/_claude [\s\S]*Extrair constante b/);
      expect(await claudeCommands()).not.toContain('Checar tipo de c');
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
