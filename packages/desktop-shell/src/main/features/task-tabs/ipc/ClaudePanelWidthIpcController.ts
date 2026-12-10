import { ipcMain, type IpcMainEvent } from 'electron';
import { z } from 'zod';
import {
  type ClaudePanelWidthEvent,
  TASK_TAB_IPC_CHANNELS
} from '../../../../shared/contracts/task-tabs-ipc';
import { CLAUDE_PANEL_IPC_CHANNELS } from '../../../../shared/contracts/claude-panel-ipc';

const widthSchema = z.number().finite().min(1).max(10000);

export interface ClaudePanelWidthIpcControllerDeps {
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  readonly sendToHost: (channel: string, payload: ClaudePanelWidthEvent) => void;
}

/** Valida o aviso da view: só a largura vem do payload; a aba vem sempre do remetente. */
export function toClaudePanelWidthEvent(tabId: string | null, payload: unknown): ClaudePanelWidthEvent | null {
  if (!tabId) {
    return null;
  }
  try {
    return { tabId, widthPx: Math.round(widthSchema.parse(payload)) };
  } catch {
    return null;
  }
}

/** Repassa à barra do Bento a largura real do painel do Claude CLI medida no Theia de uma aba. */
export class ClaudePanelWidthIpcController {
  public constructor(private readonly deps: ClaudePanelWidthIpcControllerDeps) {}

  public register(): void {
    ipcMain.on(CLAUDE_PANEL_IPC_CHANNELS.WIDTH_REPORT, (event: IpcMainEvent, payload: unknown) => {
      const report = toClaudePanelWidthEvent(this.deps.tabIdForWebContents(event.sender.id), payload);
      if (report) {
        this.deps.sendToHost(TASK_TAB_IPC_CHANNELS.CLAUDE_PANEL_WIDTH_CHANGED, report);
      }
    });
  }
}
