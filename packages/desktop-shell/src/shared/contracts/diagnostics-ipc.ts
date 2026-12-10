import { type IpcResponse } from './ipc-response';

export const DIAGNOSTICS_IPC_CHANNELS = {
  LIST_LOGS: 'bento:diagnostics:list-logs',
  CLEAR_LOGS: 'bento:diagnostics:clear-logs',
  REPORT_RENDERER_ERROR: 'bento:diagnostics:report-renderer-error'
} as const;

export type DiagnosticLogLevel = 'info' | 'warn' | 'error';

export interface DiagnosticLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly level: DiagnosticLogLevel;
  readonly scope: string;
  readonly event: string;
  readonly message: string;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly stack?: string;
}

export interface DiagnosticLogsResponse {
  readonly logFilePath: string;
  readonly entries: ReadonlyArray<DiagnosticLogEntry>;
}

export interface RendererErrorReport {
  readonly scope: string;
  readonly event: string;
  readonly message: string;
  readonly stack?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface DiagnosticsBridgeApi {
  listLogs(): Promise<IpcResponse<DiagnosticLogsResponse>>;
  clearLogs(): Promise<IpcResponse<void>>;
  reportRendererError(report: RendererErrorReport): Promise<IpcResponse<void>>;
}
