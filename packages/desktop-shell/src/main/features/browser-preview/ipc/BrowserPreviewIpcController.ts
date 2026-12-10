import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { respond } from '../../../shared/ipcRespond';
import { BROWSER_PREVIEW_IPC_CHANNELS } from '../../../../shared/contracts/browser-preview-ipc';
import { type BrowserPreviewRegistry } from '../infrastructure/BrowserPreviewRegistry';

const navigateSchema = z.object({ url: z.string().min(1).max(4000) });
const watchSchema = z.object({
  width: z.number().int().min(100).max(4000),
  height: z.number().int().min(100).max(4000)
});


const respondWith = <T>(run: () => Promise<T>) => respond(run, 'Erro no navegador da aba.');

/**
 * Chamado pela aba "Navegador" do Theia. A aba vem do remetente (a view do Theia), nunca do
 * payload: uma view não controla o navegador de outra aba.
 */
export class BrowserPreviewIpcController {
  public constructor(
    private readonly registry: BrowserPreviewRegistry,
    private readonly resolveTabId: (webContentsId: number) => string | null
  ) {}

  public register(): void {
    const { registry } = this;
    const channels = BROWSER_PREVIEW_IPC_CHANNELS;
    const handle = <T>(channel: string, run: (tabId: string, payload: unknown) => Promise<T>) =>
      ipcMain.handle(channel, (event: IpcMainInvokeEvent, payload: unknown) =>
        respondWith(async () => run(this.tabOf(event), payload))
      );
    handle(channels.START, async (tabId) => {
      await registry.ensure(tabId);
      return registry.state(tabId);
    });
    handle(channels.STOP, async (tabId) => {
      await registry.stop(tabId);
      return registry.state(tabId);
    });
    handle(channels.STATE, async (tabId) => registry.state(tabId));
    handle(channels.WATCH, async (tabId, payload) => {
      await registry.watch(tabId, watchSchema.parse(payload));
      return null;
    });
    handle(channels.NAVIGATE, async (tabId, payload) => {
      await registry.navigate(tabId, navigateSchema.parse(payload).url);
      return registry.state(tabId);
    });
    handle(channels.UNWATCH, async (tabId) => {
      await registry.unwatch(tabId);
      return null;
    });
  }

  private tabOf(event: IpcMainInvokeEvent): string {
    const tabId = this.resolveTabId(event.sender.id);
    if (!tabId) {
      throw new Error('Aba não encontrada.');
    }
    return tabId;
  }
}
