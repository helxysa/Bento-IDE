import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { COMMAND_MIRROR_IPC_CHANNELS, type CommandHistoryEntryDto, type CommandMirrorStateDto } from '../../../../shared/contracts/command-mirror-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { type CommandRerunner } from '@bento/core-domain';
import { type CommandMirror } from '../infrastructure/CommandMirror';

const closeSchema = z.string().regex(/^bento_[A-Za-z0-9_.-]{1,160}$/).nullable();
const entryIdSchema = z.string().regex(/^[a-f0-9-]{36}$/);
const autoRestartSchema = z.object({ entryId: entryIdSchema, on: z.boolean() }).strict();

export interface CommandMirrorIpcDeps {
  readonly mirror: Pick<CommandMirror, 'list' | 'close'>;
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  readonly socketPath: string;
  /** Histórico de comandos da aba (painel "Comandos"). */
  readonly history?: {
    list(tabId: string): Promise<ReadonlyArray<CommandHistoryEntryDto>>;
    output(tabId: string, entryId: string): Promise<string | null>;
    entry?(tabId: string, entryId: string): Promise<CommandHistoryEntryDto | null>;
    setAutoRestart?(tabId: string, entryId: string, on: boolean): Promise<boolean>;
  };
  /** "Rodar de novo" num terminal de comando da aba (`CommandRerun`). */
  readonly rerunner?: CommandRerunner;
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

/** Histórico só da aba do remetente; id fora do formato não lê nada. */
export async function historyFor(deps: CommandMirrorIpcDeps, senderId: number): Promise<IpcResponse<ReadonlyArray<CommandHistoryEntryDto>>> {
  const tabId = deps.tabIdForWebContents(senderId);
  return { ok: true, data: tabId && deps.history ? await deps.history.list(tabId) : [] };
}

export async function historyOutputFor(deps: CommandMirrorIpcDeps, senderId: number, payload: unknown): Promise<IpcResponse<string | null>> {
  const tabId = deps.tabIdForWebContents(senderId);
  const entryId = entryIdSchema.safeParse(payload);
  if (!tabId || !deps.history || !entryId.success) {
    return { ok: true, data: null };
  }
  return { ok: true, data: await deps.history.output(tabId, entryId.data) };
}

/** Roda de novo um comando do histórico da aba do remetente; id de outra aba não acha nada. */
export async function rerunFor(deps: CommandMirrorIpcDeps, senderId: number, payload: unknown): Promise<IpcResponse<boolean>> {
  const tabId = deps.tabIdForWebContents(senderId);
  const entryId = entryIdSchema.safeParse(payload);
  const found = tabId && entryId.success ? await deps.history?.entry?.(tabId, entryId.data) : null;
  if (!tabId || !found || !deps.rerunner) {
    return { ok: true, data: false };
  }
  return { ok: true, data: await deps.rerunner.rerun(tabId, found) };
}

/** Marca "Religar sozinho"; o histórico recusa (false) quando `canAutoRestart` recusa o comando. */
export async function autoRestartFor(deps: CommandMirrorIpcDeps, senderId: number, payload: unknown): Promise<IpcResponse<boolean>> {
  const tabId = deps.tabIdForWebContents(senderId);
  const parsed = autoRestartSchema.safeParse(payload);
  if (!tabId || !parsed.success || !deps.history?.setAutoRestart) {
    return { ok: true, data: false };
  }
  return { ok: true, data: await deps.history.setAutoRestart(tabId, parsed.data.entryId, parsed.data.on) };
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
    ipcMain.handle(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_LIST, (event: IpcMainInvokeEvent) =>
      historyFor(this.deps, event.sender.id).catch(() => ({ ok: true, data: [] }) as const)
    );
    ipcMain.handle(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_OUTPUT, (event: IpcMainInvokeEvent, payload: unknown) =>
      historyOutputFor(this.deps, event.sender.id, payload).catch(() => ({ ok: true, data: null }) as const)
    );
    ipcMain.handle(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_RERUN, (event: IpcMainInvokeEvent, payload: unknown) =>
      rerunFor(this.deps, event.sender.id, payload).catch(() => ({ ok: true, data: false }) as const)
    );
    ipcMain.handle(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_AUTO_RESTART, (event: IpcMainInvokeEvent, payload: unknown) =>
      autoRestartFor(this.deps, event.sender.id, payload).catch(() => ({ ok: true, data: false }) as const)
    );
  }
}
