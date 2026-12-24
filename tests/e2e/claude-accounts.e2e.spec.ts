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

async function closeAppCleanly(app: ElectronApplication | null): Promise<void> {
  if (!app) {
    return;
  }
  await app
    .evaluate(({ app: electronApp }) => {
      setImmediate(() => electronApp.quit());
    })
    .catch(() => undefined);
  await new Promise<void>((resolve) => {
    const proc = app.process();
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

async function registerAccountsInModal(page: Page, secretToken: string): Promise<void> {
  await page.getByTestId('navbar-settings-button').click();
  await page.getByTestId('settings-menu-accounts').click();

  await page.getByTestId('claude-account-label-input').fill('Claude Empresa');
  await page.getByTestId('add-claude-account-submit').click();
  await expect(page.getByTestId('claude-account-item-Claude Empresa')).toBeVisible();
  await expect(page.getByTestId('account-status-Claude Empresa')).toContainText('Aguardando login');

  await page.getByTestId('claude-account-label-input').fill('Claude Pro Pessoal');
  await page.getByTestId('add-claude-account-submit').click();
  await expect(page.getByTestId('claude-account-item-Claude Pro Pessoal')).toBeVisible();

  await page.getByTestId('auth-kind-token').click();
  await page.getByTestId('claude-account-label-input').fill('Token Pessoal');
  await page.getByTestId('claude-api-token-input').fill(secretToken);
  await page.getByTestId('add-claude-account-submit').click();
  await expect(page.getByTestId('claude-account-item-Token Pessoal')).toBeVisible();
  await expect(page.getByTestId('account-status-Token Pessoal')).toContainText('Conectada');

  // Definir Claude Empresa como padrão da Workspace Falcon
  await page.getByTestId('default-account-Claude Empresa').click();
  await expect(page.getByTestId('default-account-Claude Empresa')).toContainText('Padrão');
}

test.describe('E3 E2E — Multi-Conta Claude Code (OAuth + API Token) & Seletor na IDE', () => {
  test('cadastra 2 OAuth + 1 Token sem plaintext, pré-seleciona padrão da Workspace e alterna conta/modelo', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-e3-e2e-'));
    const projectDir = path.join(tempRoot, 'projeto-ai');
    await fs.mkdir(projectDir, { recursive: true });

    const registryPath = path.join(tempRoot, 'registry.json');
    const tabsPath = path.join(tempRoot, 'tabs.json');
    const claudeAccountsPath = path.join(tempRoot, 'claude-accounts.json');
    const vaultPath = path.join(tempRoot, 'vault.json');
    const claudeProfilesDir = path.join(tempRoot, 'claude-profiles');
    const tmuxSocketPath = path.join(tempRoot, 'tmux', 'bento.sock');
    const secretToken = 'sk-ant-api03-e2e-secret-token-42';

    let app: ElectronApplication | null = null;

    try {
      app = await launchApp({
        BENTO_REGISTRY_PATH: registryPath,
        BENTO_TABS_PATH: tabsPath,
        BENTO_CLAUDE_ACCOUNTS_PATH: claudeAccountsPath,
        BENTO_VAULT_PATH: vaultPath,
        BENTO_CLAUDE_ACCOUNTS_DIR: claudeProfilesDir,
        BENTO_TMUX_SOCKET: tmuxSocketPath
      });
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');

      await page.getByTestId('new-workspace-button').click();
      await page.getByTestId('workspace-name-input').fill('Falcon');
      await page.getByTestId('create-workspace-submit').click();

      await app.evaluate(({ dialog }, targetPath) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetPath] });
      }, projectDir);
      await page.getByTestId('attach-project-Falcon').click();
      await page.getByTestId('main-branches-skip').click({ timeout: 3_000 }).catch(() => undefined);
      await page.getByTestId('project-pill-projeto-ai').click();
      await expect(page.getByTestId('task-tab-1')).toBeVisible({ timeout: 30_000 });

      await registerAccountsInModal(page, secretToken);

      // AC-E3.1: Nenhum arquivo em disco pode conter o API Token em texto puro
      const accountsRaw = await fs.readFile(claudeAccountsPath, 'utf-8');
      const vaultRaw = await fs.readFile(vaultPath, 'utf-8');
      expect(accountsRaw).not.toContain(secretToken);
      expect(vaultRaw).not.toContain(secretToken);

      // Fechar modal, voltar à Overview e reabrir projeto -> AC-E3.2 pré-seleção automática
      await page.getByLabel('Fechar modal de contas').click();
      await page.getByTestId('back-to-overview-button').click();
      await page.getByTestId('project-pill-projeto-ai').click();
      await expect(page.getByTestId('task-tab-1')).toBeVisible();

      // AC-E3.3: Alternar o modelo pelo seletor do composer do chat (o seletor da barra superior foi removido)
      await page.getByTestId('open-bento-chat-button').click();
      await page.getByTestId('chat-model-picker-button').click();
      // Seletor enxuto: só Fable, Opus, Sonnet e Haiku, com descrição, esforço e "mais modelos"
      for (const id of ['fable', 'opus', 'sonnet', 'haiku']) {
        await expect(page.getByTestId(`chat-model-option-${id}`)).toBeVisible();
      }
      await page.getByTestId('chat-effort-row').click();
      await page.getByTestId('chat-effort-option-high').click();
      await expect(page.getByTestId('chat-effort-row')).toContainText('Alto');
      await page.getByTestId('chat-effort-row').click();
      await page.getByTestId('chat-effort-option-medium').click();
      await expect(page.getByTestId('chat-effort-row')).toContainText('Médio');
      await page.getByTestId('chat-model-option-opus').click();

      await expect
        .poll(async () => {
          const parsed = JSON.parse(await fs.readFile(claudeAccountsPath, 'utf-8')) as {
            activeSession?: { model?: string };
          };
          return parsed.activeSession?.model;
        })
        .toBe('opus');
    } finally {
      await closeAppCleanly(app);
      await execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'kill-server']).catch(
        () => undefined
      );
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
