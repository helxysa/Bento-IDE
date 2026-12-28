import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
import { callMcpTool, type McpConfigFile } from './ideMcp';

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


async function theiaHasClaudeTerminal(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(async ({ webContents }) => {
    for (const contents of webContents.getAllWebContents()) {
      if (!contents.getURL().includes('#')) {
        continue;
      }
      const found = await contents
        .executeJavaScript(
          "!!document.querySelector('#bento-claude-cli') && document.querySelector('#bento-claude-cli').offsetWidth > 300"
        )
        .catch(() => false);
      if (found) {
        return true;
      }
    }
    return false;
  });
}

test.describe('Toggle Chat / Claude Code no terminal do Theia', () => {
  test('alterna para o terminal, cria sessão tmux própria e volta ao chat sem fechá-la', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-claude-cli-e2e-'));
    const repoDir = await initTempGitProject(tempRoot);
    const tabsPath = path.join(tempRoot, 'tabs.json');
    const tmuxSocketPath = path.join(tempRoot, 'tmux', 'bento.sock');
    let app: ElectronApplication | null = null;

    try {
      app = await launchApp({
        BENTO_REGISTRY_PATH: path.join(tempRoot, 'registry.json'),
        BENTO_TABS_PATH: tabsPath,
        BENTO_WORKTREES_DIR: path.join(tempRoot, 'worktrees'),
        BENTO_TMUX_SOCKET: tmuxSocketPath
      });
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await createFalconAndOpenIde(app, page, repoDir);

      const tabsFile = JSON.parse(await fs.readFile(tabsPath, 'utf-8')) as { tabs: PersistedTab[] };
      const claudeSession = `${tabsFile.tabs[0]!.tmuxSessionName}_claude`;

      const toggle = page.getByTestId('toggle-claude-cli-button');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => hasTmuxSession(tmuxSocketPath, claudeSession), { timeout: 15_000 }).toBe(true);
      await expect.poll(() => theiaHasClaudeTerminal(app!), { timeout: 30_000 }).toBe(true);

      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(() => theiaHasClaudeTerminal(app!), { timeout: 10_000 }).toBe(false);
      expect(await hasTmuxSession(tmuxSocketPath, claudeSession)).toBe(true);

      await toggle.click();
      await expect.poll(() => theiaHasClaudeTerminal(app!), { timeout: 15_000 }).toBe(true);
    } finally {
      if (app) {
        await app.evaluate(({ app: electronApp }) => setImmediate(() => electronApp.quit())).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 1500));
        app.process().kill('SIGKILL');
      }
      await execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'kill-server']).catch(() => undefined);
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});

/** Roda JS na view do Theia (WebContentsView) e devolve o resultado. */
async function inTheia<T>(app: ElectronApplication, script: string): Promise<T> {
  return app.evaluate(async ({ webContents }, code) => {
    for (const contents of webContents.getAllWebContents()) {
      if (contents.getURL().includes('#')) {
        return contents.executeJavaScript(code);
      }
    }
    return null;
  }, script) as Promise<T>;
}

async function clickDialogButton(app: ElectronApplication, label: string): Promise<boolean> {
  return inTheia<boolean>(
    app,
    `(() => { const b = [...document.querySelectorAll('.bento-proposal-bar button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(label)}); if (b) { b.click(); return true; } return false; })()`
  );
}

test.describe('MCP do IDE com o Theia real'
, () => {
  test('open_file_at_line abre no editor, get_active_editor lê de volta e segredo de fora é recusado', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-mcp-e2e-'));
    const repoDir = await initTempGitProject(tempRoot);
    await fs.writeFile(path.join(repoDir, 'README.md'), '# Original\nlinha 2\nlinha 3\n', 'utf-8');
    const mcpDir = path.join(tempRoot, 'mcp');
    const tmuxSocketPath = path.join(tempRoot, 'tmux', 'bento.sock');
    let app: ElectronApplication | null = null;

    try {
      app = await launchApp({
        BENTO_REGISTRY_PATH: path.join(tempRoot, 'registry.json'),
        BENTO_TABS_PATH: path.join(tempRoot, 'tabs.json'),
        BENTO_WORKTREES_DIR: path.join(tempRoot, 'worktrees'),
        BENTO_TMUX_SOCKET: tmuxSocketPath,
        BENTO_MCP_DIR: mcpDir
      });
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await createFalconAndOpenIde(app, page, repoDir);
      // A oferta de skills cobre o editor, e apply_edit exige a aba à vista
      await page.getByTestId('skills-offer-later').click();
      await page.getByTestId('toggle-claude-cli-button').click();

      const findConfig = async (): Promise<string | undefined> =>
        (await fs.readdir(mcpDir).catch(() => [] as string[])).find((name) => name.endsWith('.json'));
      await expect.poll(findConfig, { timeout: 15_000 }).toBeDefined();
      const configFile = (await findConfig())!;
      const config = (JSON.parse(await fs.readFile(path.join(mcpDir, configFile), 'utf-8')) as McpConfigFile).mcpServers['bento-ide']!;
      expect((await fs.stat(path.join(mcpDir, configFile))).mode & 0o777).toBe(0o600);

      await expect.poll(async () => (await callMcpTool(config, 'open_file_at_line', { path: 'README.md', line: 3 })).isError, { timeout: 30_000 }).toBe(false);
      await expect
        .poll(async () => JSON.parse((await callMcpTool(config, 'get_active_editor', {})).text), { timeout: 15_000 })
        .toMatchObject({ active: true, path: 'README.md', line: 3 });

      const secret = path.join(tempRoot, 'chave.pem');
      await fs.writeFile(secret, 'segredo');
      for (const bad of ['../nao-existe', secret]) {
        expect((await callMcpTool(config, 'open_file', { path: bad })).isError).toBe(true);
      }

      // --- ferramentas restantes ---
      const json = async (name: string, args: unknown = {}) => JSON.parse((await callMcpTool(config, name, args)).text);
      expect(await json('get_open_files')).toEqual([{ path: 'README.md', dirty: false, active: true }]);
      expect(await json('get_cursor_position')).toMatchObject({ path: 'README.md', line: 3 });
      expect(await json('get_active_file_content')).toMatchObject({ path: 'README.md', content: '# Original\nlinha 2\nlinha 3\n' });
      expect(await json('get_editor_selection')).toMatchObject({ path: 'README.md', text: '' });
      expect(await json('get_workspace_context')).toMatchObject({ activeFile: 'README.md', openFiles: [{ path: 'README.md' }] });
      expect(Array.isArray(await json('get_diagnostics'))).toBe(true);
      expect((await callMcpTool(config, 'reveal_file', { path: 'README.md' })).isError).toBe(false);
      const readme = path.join(repoDir, 'README.md');
      expect((await callMcpTool(config, 'execute_ide_command', { command: 'core.save' })).isError).toBe(false);
      // O Theia grava esvaziando o arquivo: "salvo" antes da hora faria a próxima leitura achá-lo vazio
      const seen = new Set<string>();
      for (const until = Date.now() + 500; Date.now() < until; ) {
        seen.add(readFileSync(readme, 'utf-8'));
      }
      expect([...seen]).toEqual(['# Original\nlinha 2\nlinha 3\n']);
      expect((await callMcpTool(config, 'execute_ide_command', { command: 'terminal:new' })).isError).toBe(true);
      expect((await callMcpTool(config, 'show_diff', { path: 'README.md', new_content: '# Novo\n' })).isError).toBe(false);

      // apply_edit: recusar não grava; aprovar grava. A aba precisa estar ativa e o diálogo aparece no Theia.
      const edit = { path: 'README.md', edits: [{ old_text: 'linha 2', new_text: 'linha dois' }] };
      const rejected = callMcpTool(config, 'apply_edit', edit);
      await expect.poll(() => clickDialogButton(app!, 'Rejeitar'), { timeout: 20_000 }).toBe(true);
      expect(JSON.parse((await rejected).text)).toMatchObject({ applied: false });
      expect(await fs.readFile(readme, 'utf-8')).toBe('# Original\nlinha 2\nlinha 3\n');

      const approved = callMcpTool(config, 'apply_edit', edit);
      await expect.poll(() => clickDialogButton(app!, 'Aceitar'), { timeout: 20_000 }).toBe(true);
      expect(JSON.parse((await approved).text)).toMatchObject({ applied: true });
      expect(await fs.readFile(readme, 'utf-8')).toBe('# Original\nlinha dois\nlinha 3\n');

      // As extensões embutidas ativam: TypeScript e Vue acusam o erro de tipo
      const typeError = "const n: number = 'x';\nconsole.log(n);\n";
      for (const [file, content] of [['a.ts', typeError], ['B.vue', `<script setup lang="ts">\n${typeError}</script>\n`]] as const) {
        await fs.writeFile(path.join(repoDir, file), content);
        await callMcpTool(config, 'open_file', { path: file });
        await expect.poll(async () => JSON.stringify(await json('get_diagnostics', { path: file })), { timeout: 20_000 }).toContain('not assignable');
      }

      const denied = await fetch(config.url, { method: 'POST', body: '{}' });
      expect(denied.status).toBe(401);
    } finally {
      if (app) {
        await app.evaluate(({ app: electronApp }) => setImmediate(() => electronApp.quit())).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 1500));
        app.process().kill('SIGKILL');
      }
      await execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'kill-server']).catch(() => undefined);
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
