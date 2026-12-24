import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

async function launchApp(registryPath: string, accountsPath: string): Promise<ElectronApplication> {
  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key !== 'ELECTRON_RUN_AS_NODE' && value !== undefined) {
      cleanEnv[key] = value;
    }
  }
  cleanEnv['BENTO_REGISTRY_PATH'] = registryPath;
  cleanEnv['BENTO_CLAUDE_ACCOUNTS_PATH'] = accountsPath;

  return electron.launch({
    args: ['--no-sandbox', '--ozone-platform-hint=auto', MAIN_ENTRY],
    env: cleanEnv
  });
}

test.describe('Navbar Config & Search Everywhere (estilo JetBrains)', () => {
  test('abre Contas Claude pelo menu de engrenagem e encontra opções via Ctrl+K e Shift+Shift', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-palette-e2e-'));
    const registryPath = path.join(tempRoot, 'registry.json');
    const accountsPath = path.join(tempRoot, 'claude-accounts.json');
    let app: ElectronApplication | null = null;

    try {
      app = await launchApp(registryPath, accountsPath);
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');

      // 1. Botão de engrenagem na navbar -> menu -> Contas Claude
      await expect(page.getByTestId('window-minimize-button')).toBeVisible();
      await page.getByTestId('navbar-settings-button').click();
      await expect(page.getByTestId('navbar-settings-menu')).toBeVisible();
      await page.getByTestId('settings-menu-accounts').click();
      await expect(page.getByTestId('claude-account-label-input')).toBeVisible();
      await page.getByLabel('Fechar modal de contas').click();

      // 2. Search Everywhere via Ctrl+K -> buscar "claude" -> Enter abre Contas Claude
      await page.keyboard.press('Control+k');
      await expect(page.getByTestId('search-everywhere-modal')).toBeVisible();
      await page.getByTestId('search-everywhere-input').fill('conta claude');
      await expect(page.getByTestId('palette-item-open-claude-accounts')).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('claude-account-label-input')).toBeVisible();
      await page.getByLabel('Fechar modal de contas').click();

      // 3. Search Everywhere via Shift+Shift -> buscar "nova" -> Enter abre Nova Workspace
      await page.keyboard.press('Shift');
      await page.keyboard.press('Shift');
      await expect(page.getByTestId('search-everywhere-modal')).toBeVisible();
      await page.getByTestId('search-everywhere-input').fill('nova');
      await expect(page.getByTestId('palette-item-new-workspace')).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('workspace-name-input')).toBeVisible();
    } finally {
      await app?.close();
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
