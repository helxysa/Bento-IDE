import { ipcMain, type IpcMainEvent } from 'electron';
import { z } from 'zod';
import { type DisplayBackendName } from '@bento/core-domain';
import { FLUENCY_IPC_CHANNELS, type FluencyReportDto } from '../../../../shared/contracts/fluency-ipc';
import { type BentoDiagnosticsLogger } from '../infrastructure/BentoDiagnosticsLogger';

/** O log guarda 600 entradas: com este intervalo, os relatórios não expulsam os tempos de abertura. */
const MIN_INTERVAL_MS = 5 * 60_000 - 5_000;

const value = z.number().finite().min(0).max(100_000);
const reportSchema = z
  .object({
    paintP95Ms: value.optional(),
    paintN: value,
    echoP95Ms: value.optional(),
    echoN: value,
    longTaskMaxMs: value.optional(),
    longTaskN: value,
    viewWidth: value,
    viewHeight: value,
    dpr: value,
    cols: value.optional(),
    rows: value.optional(),
    webgl: value.optional()
  })
  .strict();

export interface FluencyIpcControllerDeps {
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  readonly logger: Pick<BentoDiagnosticsLogger, 'info'>;
  readonly screen: () => { readonly hz: number; readonly scale: number };
  readonly backend: DisplayBackendName;
  readonly now?: () => number;
}

export function toFluencyReport(fromTabView: boolean, payload: unknown): FluencyReportDto | null {
  if (!fromTabView) {
    return null;
  }
  try {
    return reportSchema.parse(payload) as FluencyReportDto;
  } catch {
    return null;
  }
}

/** Grava no diagnóstico quanto a IDE de uma aba demora para responder (R64): só números e o backend. */
export class FluencyIpcController {
  private lastAt = Number.NEGATIVE_INFINITY;

  public constructor(private readonly deps: FluencyIpcControllerDeps) {}

  public register(): void {
    ipcMain.on(FLUENCY_IPC_CHANNELS.REPORT, (event: IpcMainEvent, payload: unknown) => this.accept(event.sender.id, payload));
  }

  public accept(webContentsId: number, payload: unknown): void {
    const report = toFluencyReport(this.deps.tabIdForWebContents(webContentsId) !== null, payload);
    const now = (this.deps.now ?? Date.now)();
    if (!report || now - this.lastAt < MIN_INTERVAL_MS) {
      return;
    }
    this.lastAt = now;
    this.deps.logger.info({
      scope: 'fluency',
      event: 'ide.fluency',
      message: 'Fluidez da IDE',
      details: { ...report, ...this.deps.screen(), backend: this.deps.backend }
    });
  }
}
