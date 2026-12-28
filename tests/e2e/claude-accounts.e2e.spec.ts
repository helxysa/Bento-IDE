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

  const label = page.getByTestId('claude-account-label-input');
  await label.fill('Claude Empresa');
  await page.getByTestId('add-claude-account-submit').click();
  await expect(page.getByTestId('claude-account-item-Claude Empresa')).toBeVisible();
  await expect(page.getByTestId('account-status-Claude Empresa')).toContainText('Aguardando login');
  // O formulário se limpa depois de a conta aparecer: digitar antes disso perde o texto
  await expect(label).toHaveValue('');

  await label.fill('Claude Pro Pessoal');
  await page.getByTestId('add-claude-account-submit').click();
  await expect(page.getByTestId('claude-account-item-Claude Pro Pessoal')).toBeVisible();
  await expect(label).toHaveValue('');

  await page.getByTestId('auth-kind-token').click();
  await label.fill('Token Pessoal');
  await page.getByTestId('claude-api-token-input').fill(secretToken);
  await page.getByTestId('add-claude-account-submit').click();
  await expect(page.getByTestId('claude-account-item-Token Pessoal')).toBeVisible();
  await expect(page.getByTestId('account-status-Token Pessoal')).toContainText('Conectada');

  // Padrão da Workspace Falcon: não a primeira da lista, que valeria mesmo sem escolha
  await page.getByTestId('default-account-Claude Pro Pessoal').click();
  await expect(page.getByTestId('default-account-Claude Pro Pessoal')).toContainText('Padrão');
}

test.describe('E3 E2E — Multi-Conta Claude Code (OAuth + API Token)', () => {
  test('cadastra 2 OAuth + 1 Token sem plaintext e abre o Claude da aba com a conta padrão da Workspace', async () => {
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

      // Fechar modal, voltar à Overview e reabrir projeto -> a conta padrão continua valendo
      await page.getByLabel('Fechar modal de contas').click();
      await page.getByTestId('back-to-overview-button').click();
      await page.getByTestId('project-pill-projeto-ai').click();
      await expect(page.getByTestId('task-tab-1')).toBeVisible();

      // AC-E3.2: o Claude da aba abre na pasta de config da conta padrão
      const readAccounts = async () =>
        JSON.parse(await fs.readFile(claudeAccountsPath, 'utf-8')) as {
          accounts: { id: string; label: string; configDir: string | null }[];
          activeSession: { accountId: string } | null;
        };
      const chosen = (await readAccounts()).accounts.find((account) => account.label === 'Claude Pro Pessoal')!;
      await expect.poll(async () => (await readAccounts()).activeSession?.accountId).toBe(chosen.id);
      await page.getByTestId('toggle-claude-cli-button').click();
      const { tabs } = JSON.parse(await fs.readFile(tabsPath, 'utf-8')) as { tabs: { tmuxSessionName: string }[] };
      const claudeSession = `${tabs[0]!.tmuxSessionName}_claude`;
      await expect
        .poll(
          () =>
            execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'show-environment', '-t', claudeSession, 'CLAUDE_CONFIG_DIR']).then(
              ({ stdout }) => stdout.trim(),
              () => null
            ),
          { timeout: 15_000 }
        )
        .toBe(`CLAUDE_CONFIG_DIR=${chosen.configDir}`);
    } finally {
      await closeAppCleanly(app);
      await execFileAsync('/usr/bin/tmux', ['-S', tmuxSocketPath, 'kill-server']).catch(
        () => undefined
      );
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
