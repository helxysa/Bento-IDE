import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { COMMAND_MIRROR_IPC_CHANNELS, type CommandMirrorStateDto } from '../../../../shared/contracts/command-mirror-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { type CommandMirror } from '../infrastructure/CommandMirror';

const closeSchema = z.string().regex(/^bento_[A-Za-z0-9_.-]{1,160}$/).nullable();

export interface CommandMirrorIpcDeps {
  readonly mirror: Pick<CommandMirror, 'list' | 'close'>;
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  readonly socketPath: string;
}

function parseClose(payload: unknown): { readonly ok: true; readonly name: string | null } | { readonly ok: false } {
  try {
    return { ok: true, name: closeSchema.parse(payload) };
  } catch {
    return { ok: false };
  }
}

/** Lista da aba do remetente: a view só vê e fecha os próprios terminais. */
export async function mirrorStateFor(deps: CommandMirrorIpcDeps, senderId: number): Promise<IpcResponse<CommandMirrorStateDto | null>> {
  const tabId = deps.tabIdForWebContents(senderId);
  return { ok: true, data: tabId ? { socketPath: deps.socketPath, sessions: await deps.mirror.list(tabId) } : null };
}

/** Fecha um terminal (ou todos, com null) da aba do remetente; nome de outra aba não casa e nada acontece. */
export async function closeFor(deps: CommandMirrorIpcDeps, senderId: number, payload: unknown): Promise<IpcResponse<number>> {
  const tabId = deps.tabIdForWebContents(senderId);
  const parsed = parseClose(payload);
  if (!tabId || !parsed.ok) {
    return { ok: true, data: 0 };
  }
  return { ok: true, data: await deps.mirror.close(tabId, parsed.name) };
}

export class CommandMirrorIpcController {
  public constructor(private readonly deps: CommandMirrorIpcDeps) {}

  public register(): void {
    ipcMain.handle(COMMAND_MIRROR_IPC_CHANNELS.LIST, (event: IpcMainInvokeEvent) =>
      mirrorStateFor(this.deps, event.sender.id).catch(() => ({ ok: true, data: null }) as const)
    );
    ipcMain.handle(COMMAND_MIRROR_IPC_CHANNELS.CLOSE, (event: IpcMainInvokeEvent, payload: unknown) =>
      closeFor(this.deps, event.sender.id, payload).catch(() => ({ ok: true, data: 0 }) as const)
    );
  }
}
