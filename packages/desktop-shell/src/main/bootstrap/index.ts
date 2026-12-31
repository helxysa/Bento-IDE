import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, type WebContents } from 'electron';
import { WINDOW_CONTROLS_IPC_CHANNELS } from '../../shared/contracts/window-controls-ipc';
import { isPackagedApp } from '../shared/nodeRuntime';
import { buildAppRelease } from './buildAppRelease';
import { buildAppUpdate } from './buildAppUpdate';
import { MainContainer } from './MainContainer';
import { childGone, watchViewCrash } from './viewCrashRecovery';

let activeMainWindow: BrowserWindow | null = null;

function registerWindowControlsIpc(): void {
  ipcMain.handle(WINDOW_CONTROLS_IPC_CHANNELS.MINIMIZE, () => {
    const win = BrowserWindow.getFocusedWindow() ?? activeMainWindow;
    win?.minimize();
  });

  ipcMain.handle(WINDOW_CONTROLS_IPC_CHANNELS.TOGGLE_MAXIMIZE, () => {
    const win = BrowserWindow.getFocusedWindow() ?? activeMainWindow;
    if (!win) {
      return;
    }
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.handle(WINDOW_CONTROLS_IPC_CHANNELS.CLOSE, () => {
    const win = BrowserWindow.getFocusedWindow() ?? activeMainWindow;
    win?.close();
  });
}

/** Aviso nativo: a tela que caiu pode ser a própria janela, que não desenharia mais nada. */
function warnViewDown(): void {
  const options = {
    type: 'warning' as const,
    message: 'Uma tela do Bento caiu várias vezes seguidas',
    detail: 'Ela não será recarregada de novo. Feche e abra o Bento; os terminais e o Claude continuam rodando.',
    buttons: ['Fechar o Bento', 'Agora não']
  };
  const owner = activeMainWindow && !activeMainWindow.isDestroyed() ? activeMainWindow : null;
  // A janela não tem moldura: se foi ela que caiu, este botão é a saída.
  void (owner ? dialog.showMessageBox(owner, options) : dialog.showMessageBox(options)).then(({ response }) => {
    if (response === 0) {
      app.quit();
    }
  });
}

function recoverCrashedView(contents: WebContents, logger: MainContainer['logger']): void {
  watchViewCrash(contents, {
    log: (details) => {
      const screen = contents.id === activeMainWindow?.webContents.id ? 'window' : 'view';
      logger.error({ scope: 'main-process', event: 'view.gone', message: `Tela caiu: ${details.reason}`, details: { ...details, screen } });
    },
    // Fora do próprio evento de queda, e só se a tela ainda existir.
    reload: () => setImmediate(() => !contents.isDestroyed() && contents.reload()),
    warn: warnViewDown,
    now: () => Date.now()
  });
}

function createMainWindow(container: MainContainer): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    title: 'Bento IDE',
    frame: false,
    backgroundColor: '#0c0d0f',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  activeMainWindow = mainWindow;
  // Desde o início do processo: quanto a pessoa espera até ver a janela pronta.
  mainWindow.webContents.once('did-finish-load', () => container.logger.timing('window.ready', process.uptime() * 1000));
  container.attachWindow(mainWindow);
  mainWindow.on('close', () => {
    container.shutdown();
  });

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  return mainWindow;
}

// O mesmo do instalador do Windows: é por ele que a barra de tarefas junta a janela ao atalho.
app.setAppUserModelId('dev.bento.ide');

// Duas cópias gravariam os mesmos arquivos, e abrir a segunda encerra o navegador das abas da primeira.
// shortcut: só trava o app instalado; `yarn dev` e os e2e abrem ao lado dele, travar quando tiverem dados próprios.
if (!isPackagedApp() || app.requestSingleInstanceLock()) {
  startBento();
} else {
  app.exit(0);
}

function startBento(): void {
  const container = new MainContainer();
  const appRelease = buildAppRelease(container.logger);

  process.on('uncaughtException', (error) => {
    container.logger.error({
      scope: 'main-process',
      event: 'process.uncaught_exception',
      message: error.message,
      error
    });
  });

  process.on('unhandledRejection', (reason) => {
    const message = reason instanceof Error ? reason.message : String(reason);
    container.logger.error({
      scope: 'main-process',
      event: 'process.unhandled_rejection',
      message,
      error: reason
    });
  });

  app.on('web-contents-created', (_event, contents) => recoverCrashedView(contents, container.logger));

  app.on('child-process-gone', (_event, details) =>
    childGone(details, (entry) =>
      container.logger.error({ scope: 'main-process', event: 'child.gone', message: `Processo filho caiu: ${entry.type} (${entry.reason})`, details: { ...entry } })
    )
  );

  void app.whenReady().then(() => {
    container.logger.timing('app.ready', process.uptime() * 1000);
    nativeTheme.themeSource = 'dark';
    container.registerIpcHandlers();
    buildAppUpdate({ release: appRelease, shutdown: () => container.shutdown(), tabs: container.tabs }).register();
    registerWindowControlsIpc();
    createMainWindow(container);
    appRelease.start();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow(container);
      }
    });
  });

  app.on('before-quit', () => {
    container.shutdown();
    appRelease.installPending();
    app.exit(0);
  });

  app.on('window-all-closed', () => {
    container.shutdown();
    appRelease.installPending();
    if (process.platform !== 'darwin') {
      app.exit(0);
    }
  });

  app.on('second-instance', () => {
    if (activeMainWindow?.isMinimized()) {
      activeMainWindow.restore();
    }
    activeMainWindow?.focus();
  });
}
