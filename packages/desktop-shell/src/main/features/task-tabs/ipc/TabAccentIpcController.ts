import { ipcMain } from 'electron';
import { z } from 'zod';
import { WORKSPACE_COLORS } from '@bento/core-domain';
import { accentCss } from '../../../../shared/contracts/accent';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';

const schema = z.object({ tabId: z.string().min(1), color: z.enum(WORKSPACE_COLORS).nullable() });

/** Leva a cor do workspace para a view da aba (a janela do Bento pinta a parte dela sozinha). */
export class TabAccentIpcController {
  public constructor(private readonly views: { setAccent(tabId: string, css: string): Promise<void> }) {}

  public register(): void {
    ipcMain.handle(TASK_TAB_IPC_CHANNELS.TAB_ACCENT, (_event, payload: unknown) => this.set(payload));
  }

  public async set(payload: unknown): Promise<IpcResponse<void>> {
    try {
      const { tabId, color } = schema.parse(payload);
      await this.views.setAccent(tabId, accentCss(color));
      return { ok: true, data: undefined };
    } catch {
      return { ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Cor de aba inválida.' } };
    }
  }
}
