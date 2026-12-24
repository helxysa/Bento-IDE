import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

async function launchBentoApp(registryPath: string): Promise<ElectronApplication> {
  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key !== 'ELECTRON_RUN_AS_NODE' && value !== undefined) {
      cleanEnv[key] = value;
    }
  }
  cleanEnv['BENTO_REGISTRY_PATH'] = registryPath;

  return electron.launch({
    args: ['--no-sandbox', '--ozone-platform-hint=auto', MAIN_ENTRY],
    env: cleanEnv
  });
}

async function stubFolderPicker(app: ElectronApplication, folderPath: string): Promise<void> {
  await app.evaluate(({ dialog }, targetPath) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [targetPath]
    });
  }, folderPath);
}

test.describe('E1 E2E — Overview de Workspaces & Vínculo de Projetos (Electron Pop!_OS)', () => {
  test('cria workspace, vincula 2 pastas, bloqueia duplicada, remove item, reinicia e exclui workspace', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-e2e-'));
    const registryPath = path.join(tempRoot, 'registry.json');
    const projectXDir = path.join(tempRoot, 'projeto-x');
    const projectYDir = path.join(tempRoot, 'projeto-y');
    await fs.mkdir(projectXDir, { recursive: true });
    await fs.mkdir(projectYDir, { recursive: true });

    let app: ElectronApplication | null = null;

    try {
      app = await launchBentoApp(registryPath);
      const page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');

      // AC-E1.1: Criar Workspace informando apenas o nome
      await page.getByTestId('new-workspace-button').click();
      await page.getByTestId('workspace-name-input').fill('Falcon');
      await page.getByTestId('create-workspace-submit').click();
      await expect(page.getByTestId('workspace-card-Falcon')).toBeVisible();

      // AC-E1.2: Vincular 2 pastas reais e alternar entre elas
      await stubFolderPicker(app, projectXDir);
      await page.getByTestId('attach-project-Falcon').click();
      await page.getByTestId('main-branches-skip').click({ timeout: 3_000 }).catch(() => undefined);
      await expect(page.getByTestId('project-pill-projeto-x')).toBeVisible();

      await stubFolderPicker(app, projectYDir);
      await page.getByTestId('attach-project-Falcon').click();
      await page.getByTestId('main-branches-skip').click({ timeout: 3_000 }).catch(() => undefined);
      await expect(page.getByTestId('project-pill-projeto-y')).toBeVisible();

      // AC-E1.2: Bloquear duplicidade da mesma pasta na mesma Workspace
      await stubFolderPicker(app, projectXDir);
      await page.getByTestId('attach-project-Falcon').click();
      await page.getByTestId('main-branches-skip').click({ timeout: 3_000 }).catch(() => undefined);
      await expect(page.getByTestId('workspaces-error-banner')).toContainText('já está vinculada');

      // AC-E1.3: Remover 1 projeto via botão X com confirmação
      await page.getByTestId('remove-project-projeto-x').click();
      await page.getByTestId('confirm-dialog-submit').click();
      await expect(page.getByTestId('project-pill-projeto-x')).toHaveCount(0);
      await expect(page.getByTestId('project-pill-projeto-y')).toBeVisible();

      // Reiniciar o app Electron e validar persistência real em disco
      await app.close();
      app = await launchBentoApp(registryPath);
      const reopenedPage = await app.firstWindow();
      await reopenedPage.waitForLoadState('domcontentloaded');

      await expect(reopenedPage.getByTestId('workspace-card-Falcon')).toBeVisible();
      await expect(reopenedPage.getByTestId('project-pill-projeto-y')).toBeVisible();

      // AC-E1.3: Excluir Workspace via botão X com confirmação
      await reopenedPage.getByTestId('delete-workspace-Falcon').click();
      await reopenedPage.getByTestId('confirm-dialog-submit').click();
      await expect(reopenedPage.getByTestId('workspace-card-Falcon')).toHaveCount(0);

      const persistedRaw = await fs.readFile(registryPath, 'utf-8');
      const persisted = JSON.parse(persistedRaw) as { workspaces: unknown[] };
      expect(persisted.workspaces).toHaveLength(0);
    } finally {
      if (app) {
        await app.close();
      }
      await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});
