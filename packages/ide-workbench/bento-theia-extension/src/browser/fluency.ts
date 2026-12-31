/** Quanto a IDE demora para responder, só em números (R64). O Bento grava e mostra por tela. */

const MIN_P95_SAMPLES = 20;
const MAX_SAMPLES = 500;
const ECHO_LIMIT_MS = 2000;
/** Teto de uma amostra: o main recusa o relatório inteiro acima de 100 s. */
const MAX_MS = 60_000;
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'Dead']);

type Kind = 'paint' | 'echo' | 'longTask';

export interface FluencyContext {
  readonly viewWidth: number;
  readonly viewHeight: number;
  readonly dpr: number;
  readonly cols?: number;
  readonly rows?: number;
  readonly webgl?: number;
}

/** Repetido de `shared/contracts/fluency-ipc.ts` do desktop-shell; o spec confere as chaves. */
export interface FluencyReport extends FluencyContext {
  readonly paintP95Ms?: number;
  readonly paintN: number;
  readonly echoP95Ms?: number;
  readonly echoN: number;
  readonly longTaskMaxMs?: number;
  readonly longTaskN: number;
}

/** `window.bentoFluency`, exposto pelo preload da view do Bento (só existe no app). */
export interface FluencyBridge {
  report(report: FluencyReport): void;
}

function p95(values: ReadonlyArray<number>): number | undefined {
  if (values.length < MIN_P95_SAMPLES) {
    return undefined;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(0.95 * sorted.length) - 1] ?? 0);
}

export class FluencyWindow {
  private samples: Record<Kind, number[]> = { paint: [], echo: [], longTask: [] };

  public add(kind: Kind, ms: number): void {
    const list = this.samples[kind];
    list.push(Math.min(MAX_MS, Math.max(0, ms)));
    if (list.length > MAX_SAMPLES) {
      list.shift();
    }
  }

  /** Teclas medidas até agora (pintura e eco). */
  public get keys(): number {
    return this.samples.paint.length + this.samples.echo.length;
  }

  public flush(context: FluencyContext): FluencyReport | null {
    const { paint, echo, longTask } = this.samples;
    if (paint.length + echo.length + longTask.length === 0) {
      return null;
    }
    this.samples = { paint: [], echo: [], longTask: [] };
    const paintP95Ms = p95(paint);
    const echoP95Ms = p95(echo);
    return {
      ...context,
      paintN: paint.length,
      echoN: echo.length,
      longTaskN: longTask.length,
      ...(paintP95Ms === undefined ? {} : { paintP95Ms }),
      ...(echoP95Ms === undefined ? {} : { echoP95Ms }),
      ...(longTask.length > 0 ? { longTaskMaxMs: Math.round(Math.max(...longTask)) } : {})
    };
  }
}

export interface KeyInput {
  readonly key: string;
  readonly timeStamp: number;
  readonly repeat: boolean;
  readonly isComposing: boolean;
}

/** Tecla que vale medir: não é repetição, modificadora sozinha nem composição de acento. */
export function isMeasurableKey(event: KeyInput): boolean {
  return !event.repeat && !event.isComposing && !MODIFIERS.has(event.key);
}

export interface FluencyProbeDeps {
  readonly now: () => number;
  readonly frame: (next: () => void) => void;
  readonly visible: () => boolean;
}

/** Da tecla (fora do terminal) até dois quadros depois. */
export class FluencyProbe {
  private hiddenTimes = 0;

  public constructor(private readonly window: FluencyWindow, private readonly deps: FluencyProbeDeps) {}

  /** A view saiu da tela: o quadro pendente só roda na volta e não vale. */
  public hidden(): void {
    this.hiddenTimes += 1;
  }

  public keydown(event: KeyInput): void {
    if (!isMeasurableKey(event) || !this.deps.visible()) {
      return;
    }
    const hiddenAtKey = this.hiddenTimes;
    this.deps.frame(() =>
      this.deps.frame(() => {
        if (this.deps.visible() && hiddenAtKey === this.hiddenTimes) {
          this.window.add('paint', this.deps.now() - event.timeStamp);
        }
      })
    );
  }
}

/** Eco de um terminal: tecla, envio ao shell, resposta processada e redesenho. */
export class EchoTracker {
  private start: number | null = null;
  private stage: 'key' | 'sent' | 'received' = 'key';

  public key(at: number): void {
    if (this.start === null || this.stage === 'key' || at - this.start > ECHO_LIMIT_MS) {
      this.start = at;
      this.stage = 'key';
    }
  }

  public data(): void {
    if (this.start !== null && this.stage === 'key') {
      this.stage = 'sent';
    }
  }

  public parsed(): void {
    if (this.stage === 'sent') {
      this.stage = 'received';
    }
  }

  /** Devolve o tempo do eco quando este redesenho fecha a medida; senão null. */
  public render(now: number): number | null {
    if (this.start === null || this.stage !== 'received') {
      return null;
    }
    const ms = now - this.start;
    this.start = null;
    this.stage = 'key';
    return ms > ECHO_LIMIT_MS ? null : ms;
  }
}
