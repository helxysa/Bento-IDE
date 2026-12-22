import fs from 'node:fs/promises';
import os from 'node:os';
import { dialog, Notification } from 'electron';
import { autoUpdater, type BaseUpdater } from 'electron-updater';
import {
  DesktopEntryAdapter,
  describeMissingTools,
  ExternalToolsCheckAdapter,
  GithubReleaseUpdateAdapter
} from '../features/app-release';
import { findChromiumBinary } from '../features/browser-preview';
import { ClaudeBinaryResolver } from '../features/claude-accounts';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import { JsonFileToolsSettingsRepository } from '../features/tools-settings';
import { resolveEnvOrConfigFile } from './bentoPaths';

export interface AppRelease {
  /** Começa a procurar atualização e avisa se falta algum programa na máquina. */
  readonly start: () => void;
  /** Instala a versão já baixada; chamar antes de `app.exit`. */
  readonly installPending: () => void;
}

function buildUpdater(logger: BentoDiagnosticsLogger): GithubReleaseUpdateAdapter {
  // O log do electron-updater iria para o console; erro relevante vai para o log do Bento.
  autoUpdater.logger = null;
  const logError = (message: string): void =>
    logger.error({ scope: 'app-release', event: 'update.failed', message });
  autoUpdater.on('error', (error) => logError(error.message));
  const settings = new JsonFileToolsSettingsRepository(resolveEnvOrConfigFile('BENTO_TOOLS_SETTINGS_PATH', 'tools-settings.json'));
  return new GithubReleaseUpdateAdapter({
    // No Linux todo updater (AppImage, deb, rpm) estende BaseUpdater, que tem o `install` síncrono.
    updater: autoUpdater as BaseUpdater,
    onDownloaded: (listener) => autoUpdater.on('update-downloaded', (info) => listener(info.version)),
    notify: (body, onClick) => {
      const notification = new Notification({ title: 'Bento IDE', body });
      notification.on('click', onClick);
      notification.show();
    },
    logError,
    hotRelease: async () => (await settings.read()).hotRelease
  });
}

async function warnMissingTools(): Promise<void> {
  const checker = new ExternalToolsCheckAdapter({
    hasTmux: () => fs.access('/usr/bin/tmux', fs.constants.X_OK).then(() => true, () => false),
    findClaude: () => new ClaudeBinaryResolver().findClaudeBinary(),
    findChromium: () => findChromiumBinary()
  });
  const missing = await checker.findMissing();
  if (missing.length > 0) {
    await dialog.showMessageBox({
      type: 'warning',
      title: 'Bento IDE',
      message: 'Faltam programas para o Bento funcionar inteiro',
      detail: `Instale e reabra o Bento:\n\n${describeMissingTools(missing)}`
    });
  }
}

/** No AppImage, põe o Bento na busca de apps (o `.desktop` aponta para o AppImage em uso). */
async function syncDesktopEntry(): Promise<void> {
  const appImage = process.env['APPIMAGE'];
  const appDir = process.env['APPDIR'];
  if (appImage && appDir) {
    await new DesktopEntryAdapter({ appImage, appDir, homeDir: os.homedir() }).sync();
  }
}

/** Atualização pelo GitHub Releases, entrada no menu de apps e aviso de dependências de fora. */
export function buildAppRelease(logger: BentoDiagnosticsLogger): AppRelease {
  const updater = buildUpdater(logger);
  return {
    start: () => {
      updater.start();
      void syncDesktopEntry().catch((error: unknown) =>
        logger.error({ scope: 'app-release', event: 'desktop_entry.failed', message: String(error) })
      );
      void warnMissingTools().catch((error: unknown) =>
        logger.error({ scope: 'app-release', event: 'tools_check.failed', message: String(error) })
      );
    },
    installPending: () => updater.installPending()
  };
}
