import { expect, test, type ElectronApplication } from '@playwright/test';
import { closeBento, launchBento, testFolder } from './bento';

test.describe('Navbar Config & Search Everywhere (estilo JetBrains)', () => {
  test('abre Contas Claude pelo menu de engrenagem e encontra opções via Ctrl+K e Shift+Shift', async () => {
    const tempRoot = await testFolder();
    let app: ElectronApplication | null = null;

    try {
      app = await launchBento(tempRoot);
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
      await closeBento(app, tempRoot);
    }
  });
});
