/**
 * Canal da view do Theia de cada aba para o main: quanto a IDE demora para responder. Só números.
 * Arquivo só do preload da view (FF-14). A extensão do Theia repete o tipo (`fluency.ts`).
 */
export const FLUENCY_IPC_CHANNELS = {
  REPORT: 'bento:fluency:report'
} as const;

export interface FluencyReportDto {
  readonly paintP95Ms?: number;
  readonly paintN: number;
  readonly echoP95Ms?: number;
  readonly echoN: number;
  readonly longTaskMaxMs?: number;
  readonly longTaskN: number;
  readonly viewWidth: number;
  readonly viewHeight: number;
  readonly dpr: number;
  readonly cols?: number;
  readonly rows?: number;
  readonly webgl?: number;
}

/** `window.bentoFluency` na view do Theia de cada aba. */
export interface IdeFluencyBridgeApi {
  report(report: FluencyReportDto): void;
}
