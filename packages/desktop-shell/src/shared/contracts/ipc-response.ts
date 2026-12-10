/** Resposta padrão de todo canal IPC: sucesso com dados ou erro com código e mensagem. */
export interface IpcErrorPayload {
  readonly code: string;
  readonly message: string;
}

export interface IpcSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export interface IpcFailure {
  readonly ok: false;
  readonly error: IpcErrorPayload;
}

export type IpcResponse<T> = IpcSuccess<T> | IpcFailure;
