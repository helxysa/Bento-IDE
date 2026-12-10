import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  DIAGNOSTICS_IPC_CHANNELS,
  type DiagnosticLogsResponse
} from '../../../../shared/contracts/diagnostics-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { type BentoDiagnosticsLogger } from '../infrastructure/BentoDiagnosticsLogger';

const rendererErrorSchema = z.object({
  scope: z.string().min(1),
  event: z.string().min(1),
  message: z.string().min(1),
  stack: z.string().optional(),
  details: z.record(z.unknown()).optional()
});

export class DiagnosticsIpcController {
  public constructor(private readonly logger: BentoDiagnosticsLogger) {}

  public register(): void {
    ipcMain.handle(DIAGNOSTICS_IPC_CHANNELS.LIST_LOGS, async () => {
      const entries = await this.logger.readEntries();
      return {
        ok: true,
        data: {
          logFilePath: this.logger.logFilePath,
          entries
        }
      } satisfies IpcResponse<DiagnosticLogsResponse>;
    });

    ipcMain.handle(DIAGNOSTICS_IPC_CHANNELS.CLEAR_LOGS, async () => {
      await this.logger.clear();
      return { ok: true, data: undefined } satisfies IpcResponse<void>;
    });

    ipcMain.handle(
      DIAGNOSTICS_IPC_CHANNELS.REPORT_RENDERER_ERROR,
      async (_event, payload: unknown) => {
        try {
          const parsed = rendererErrorSchema.parse(payload);
          this.logger.error({
            scope: parsed.scope,
            event: parsed.event,
            message: parsed.message,
            ...(parsed.stack !== undefined ? { stack: parsed.stack } : {}),
            ...(parsed.details !== undefined ? { details: parsed.details } : {})
          });
          return { ok: true, data: undefined } satisfies IpcResponse<void>;
        } catch (error: unknown) {
          const message =
            error instanceof Error ? error.message : 'Payload inválido de erro do renderer.';
          return {
            ok: false,
            error: { code: 'INVALID_DIAGNOSTIC_PAYLOAD', message }
          } satisfies IpcResponse<void>;
        }
      }
    );
  }
}
