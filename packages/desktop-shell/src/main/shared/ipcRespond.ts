import { ipcMain } from 'electron';
import { type DomainError, type Result } from '@bento/core-domain';
import { type IpcResponse } from '../../shared/contracts/workspaces-ipc';

/** Envelopa um handler de IPC em `IpcResponse`: sucesso com dados ou erro com mensagem legível. */
export async function respond<T>(run: () => Promise<T>, fallbackMessage: string): Promise<IpcResponse<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : fallbackMessage;
    return { ok: false, error: { code: 'UNEXPECTED_ERROR', message } };
  }
}

/** Resultado de use case (Result do domínio) vira `IpcResponse` com o código do erro de domínio. */
export function fromDomainResult<T>(result: Result<T, DomainError>): IpcResponse<T> {
  if (result.ok) {
    return { ok: true, data: result.value };
  }
  return { ok: false, error: { code: result.error.code, message: result.error.message } };
}

export function toUnexpectedError(error: unknown, fallbackMessage: string): IpcResponse<never> {
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { ok: false, error: { code: 'UNEXPECTED_ERROR', message } };
}

export interface IpcHandlerOptions {
  readonly fallbackMessage: string;
  /** Chamado com a mensagem e o erro antes de responder (ex.: log de diagnóstico). */
  readonly onError?: (message: string, error: unknown) => void;
}

/** Registra um canal: payload chega como unknown (valide com zod no handler) e erro vira IpcResponse. */
export function registerIpcHandler<T>(
  channel: string,
  handler: (payload: unknown) => Promise<IpcResponse<T>>,
  options: IpcHandlerOptions
): void {
  ipcMain.handle(channel, async (_event, payload: unknown) => {
    try {
      return await handler(payload);
    } catch (error: unknown) {
      options.onError?.(error instanceof Error ? error.message : options.fallbackMessage, error);
      return toUnexpectedError(error, options.fallbackMessage);
    }
  });
}
