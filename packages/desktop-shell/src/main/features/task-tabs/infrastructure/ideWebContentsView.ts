import { shell, type WebContents, WebContentsView } from 'electron';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';
import { tabShortcutOf } from '../../../../shared/keyboard/tabShortcuts';
import { decideWindowOpen } from './externalLinks';

/** View do Theia de uma aba: isolada (R36), com o visualizador de PDF e links externos do terminal. */
/** `shell`: a janela das abas, que recebe Alt+número e Alt+T digitados dentro do Theia. */
export function createIdeWebContentsView(preload: string | null | undefined, shellContents: WebContents): WebContentsView {
  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Só o visualizador de PDF nativo do Chromium (Electron não tem outro plugin): abre `.pdf` na IDE.
      plugins: true,
      ...(preload ? { preload } : {})
    }
  });
  view.setBackgroundColor('#181a1f');
  // Link http/https clicado no terminal do Claude abre no navegador do sistema; o resto como sempre.
  view.webContents.setWindowOpenHandler((details) => {
    const decision = decideWindowOpen(details);
    if (decision.action === 'external') {
      void shell.openExternal(decision.url);
    }
    return decision.action === 'default' ? { action: 'allow' } : { action: 'deny' };
  });
  view.webContents.on('before-input-event', (event, input) => {
    const shortcut = input.type === 'keyDown' ? tabShortcutOf(input) : null;
    if (shortcut) {
      event.preventDefault();
      shellContents.send(TASK_TAB_IPC_CHANNELS.TAB_SHORTCUT, shortcut);
    }
  });
  view.webContents.on('will-prevent-unload', (event) => {
    event.preventDefault();
  });
  return view;
}
