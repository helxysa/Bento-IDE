import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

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

test.describe('Branches principais e worktree por branch', () => {
  test('lista todas as branches, salva a escolha e cria a aba a partir dela', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-branches-e2e-'));
    const repo = await initRepo(root);
    const tabsPath = path.join(root, 'tabs.json');
    const app = await launch({
      BENTO_REGISTRY_PATH: path.join(root, 'registry.json'),
      BENTO_TABS_PATH: tabsPath,
      BENTO_WORKTREES_DIR: path.join(root, 'worktrees'),
      BENTO_TMUX_SOCKET: path.join(root, 'tmux', 'bento.sock')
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
      

      await expect(page.getByTestId('active-tab-origin')).toHaveText('homologacao');
      await expect(page.getByTestId('active-tab-worktree')).toContainText('bento/');
      const readTab2 = async (): Promise<string | null> => {
        const file = JSON.parse(await fs.readFile(tabsPath, 'utf-8')) as {
          tabs: { index: number; workspaceDirectory: string }[];
        };
        return file.tabs.find((t) => t.index === 2)?.workspaceDirectory ?? null;
      };
      await expect.poll(readTab2, { timeout: 15_000 }).not.toBeNull();
      const tab2Dir = (await readTab2())!;
      await expect(fs.stat(path.join(tab2Dir, 'so-na-homologacao.txt'))).resolves.toBeTruthy();
      // cada aba tem o seu chat: aba 2 nasce vazia e voltar à aba 1 retoma a conversa de lá
      await page.getByTestId('open-bento-chat-button').click();
      await page.getByTestId('task-tab-2').click();
      await page.getByTestId('chat-composer-input').fill('/clear');
      await page.getByTestId('chat-send-button').click();
      await page.getByTestId('chat-composer-input').fill('tarefa Y na aba 2');
      await page.getByTestId('chat-send-button').click();
      await expect(page.getByTestId('chat-turn-1')).toContainText('tarefa Y na aba 2');
      await page.getByTestId('task-tab-1').click();
      await expect(page.getByTestId('chat-turn-1')).toHaveCount(0);
      await page.getByTestId('chat-composer-input').fill('tarefa X na aba 1');
      await page.getByTestId('chat-send-button').click();
      await expect(page.getByTestId('chat-turn-1')).toContainText('tarefa X na aba 1');
      await page.getByTestId('task-tab-2').click();
      await expect(page.getByTestId('chat-turn-1')).toContainText('tarefa Y na aba 2');
      await expect(page.getByTestId('chat-turn-2')).toHaveCount(0);

      // skills do Claude vão sempre; pasta escolhida também
      const skillLink = path.join(tab2Dir, '.claude', 'skills', 'fluxo-desenvolvimento');
      expect(await fs.readFile(path.join(skillLink, 'SKILL.md'), 'utf-8')).toBe('skill\n');
      const extraLink = path.join(tab2Dir, 'docs-extra');
      expect((await fs.lstat(extraLink)).isSymbolicLink()).toBe(true);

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
