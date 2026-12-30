import { ipcMain, type IpcMainEvent } from 'electron';
import { z } from 'zod';
import {
  type ClaudePanelStateEvent,
  type ClaudePanelWidthEvent,
  TASK_TAB_IPC_CHANNELS
} from '../../../../shared/contracts/task-tabs-ipc';
import { CLAUDE_PANEL_IPC_CHANNELS, type ReadyStage } from '../../../../shared/contracts/claude-panel-ipc';

const stageSchema = z.enum(['ide', 'cli']);
const widthSchema = z.number().finite().min(1).max(10000);
const stateSchema = z.object({ state: z.enum(['closed', 'failed']), message: z.string().transform((text) => text.slice(0, 500)).optional() });

export interface ClaudePanelWidthIpcControllerDeps {
  readonly onClosed: (tabId: string) => void;
  readonly onReady: (tabId: string, stage: ReadyStage) => void;
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  readonly sendToHost: (channel: string, payload: ClaudePanelWidthEvent | ClaudePanelStateEvent) => void;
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

export function toClaudePanelStateEvent(tabId: string | null, payload: unknown): ClaudePanelStateEvent | null {
  const parsed = stateSchema.safeParse(payload);
  return tabId && parsed.success ? { tabId, ...parsed.data } : null;
}

/** A IDE ou o CLI da view ficaram prontos; a aba vem do remetente. */
export function toReadyReport(tabId: string | null, payload: unknown): { readonly tabId: string; readonly stage: ReadyStage } | null {
  const parsed = stageSchema.safeParse(payload);
  return tabId && parsed.success ? { tabId, stage: parsed.data } : null;
}

/** Repassa à barra do Bento a largura real do painel do Claude CLI medida no Theia de uma aba. */
export class ClaudePanelWidthIpcController {
  public constructor(private readonly deps: ClaudePanelWidthIpcControllerDeps) {}

  public register(): void {
    ipcMain.on(CLAUDE_PANEL_IPC_CHANNELS.READY_REPORT, (event: IpcMainEvent, payload: unknown) => {
      const report = toReadyReport(this.deps.tabIdForWebContents(event.sender.id), payload);
      if (report) {
        this.deps.onReady(report.tabId, report.stage);
      }
    });
    ipcMain.on(CLAUDE_PANEL_IPC_CHANNELS.STATE_REPORT, (event: IpcMainEvent, payload: unknown) => {
      const report = toClaudePanelStateEvent(this.deps.tabIdForWebContents(event.sender.id), payload);
      if (report) {
        this.deps.onClosed(report.tabId);
        this.deps.sendToHost(TASK_TAB_IPC_CHANNELS.CLAUDE_PANEL_STATE_CHANGED, report);
      }
    });
    ipcMain.on(CLAUDE_PANEL_IPC_CHANNELS.WIDTH_REPORT, (event: IpcMainEvent, payload: unknown) => {
      const report = toClaudePanelWidthEvent(this.deps.tabIdForWebContents(event.sender.id), payload);
      if (report) {
        this.deps.sendToHost(TASK_TAB_IPC_CHANNELS.CLAUDE_PANEL_WIDTH_CHANGED, report);
      }
    });
  }
}
