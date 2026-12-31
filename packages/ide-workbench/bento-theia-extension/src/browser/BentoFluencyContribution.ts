import { type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { inject, injectable } from '@theia/core/shared/inversify';
import { TerminalService } from '@theia/terminal/lib/browser/base/terminal-service';
import { type TerminalWidget } from '@theia/terminal/lib/browser/base/terminal-widget';
import { EchoTracker, FluencyProbe, FluencyWindow, isMeasurableKey, type FluencyBridge, type FluencyContext } from './fluency.js';

const REPORT_EVERY_MS = 5 * 60_000;
/** O timer confere a cada minuto: igual ao intervalo, um disparo adiantado esperaria mais 5 min. */
const CHECK_EVERY_MS = 60_000;
/** Menos teclas que isto não dá p95 e tomaria a vez da aba em uso. */
const MIN_KEYS = 20;
/** Depois do layout pronto o Theia ainda carrega extensões: travamento daí não é do uso. */
const BOOT_GRACE_MS = 10_000;

interface Disposable {
  dispose(): void;
}

/** Campos do `TerminalWidgetImpl` do Theia 1.77 (`term` é privado) e do xterm 5.3. */
interface MeasurableTerminal {
  readonly node: HTMLElement;
  readonly webglAddon?: unknown;
  readonly term?: {
    readonly cols: number;
    readonly rows: number;
    onData(listener: () => void): Disposable;
    onWriteParsed(listener: () => void): Disposable;
    onRender(listener: () => void): Disposable;
  };
}

/** Mede a resposta da IDE ao teclado e os travamentos, e manda só números ao Bento (R64). */
@injectable()
export class BentoFluencyContribution implements FrontendApplicationContribution {
  @inject(TerminalService)
  private readonly terminals: TerminalService;

  private readonly samples = new FluencyWindow();
  private readonly trackers = new Map<MeasurableTerminal, EchoTracker>();
  private lastTerminal: MeasurableTerminal | undefined;
  private lastReportAt = Number.NEGATIVE_INFINITY;
  private warned = false;

  private get bridge(): FluencyBridge | undefined {
    return (window as Window & { bentoFluency?: FluencyBridge }).bentoFluency;
  }

  public onDidInitializeLayout(): void {
    if (!this.bridge) {
      return;
    }
    const visible = () => document.visibilityState === 'visible';
    const probe = new FluencyProbe(this.samples, { now: () => performance.now(), frame: (next) => void requestAnimationFrame(next), visible });
    this.terminals.all.forEach((widget) => this.watch(widget));
    this.terminals.onDidCreateTerminal((widget) => this.watch(widget));
    window.addEventListener(
      'keydown',
      (event) => {
        const terminal = [...this.trackers.keys()].find((candidate) => candidate.node.contains(document.activeElement));
        if (!terminal) {
          probe.keydown(event);
        } else if (isMeasurableKey(event) && visible()) {
          this.lastTerminal = terminal;
          this.trackers.get(terminal)?.key(event.timeStamp);
        }
      },
      true
    );
    window.setTimeout(() => this.watchLongTasks(visible), BOOT_GRACE_MS);
    window.setInterval(() => this.report(), CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', () => {
      if (!visible()) {
        probe.hidden();
        this.report();
      }
    });
  }

  private watch(widget: TerminalWidget): void {
    const terminal = widget as unknown as MeasurableTerminal;
    const term = terminal.term;
    if (!term) {
      if (!this.warned) {
        this.warned = true;
        console.warn('[bento] o Theia mudou o terminal: o eco não será medido');
      }
      return;
    }
    const tracker = new EchoTracker();
    this.trackers.set(terminal, tracker);
    const listeners = [
      term.onData(() => tracker.data()),
      term.onWriteParsed(() => tracker.parsed()),
      term.onRender(() => {
        const ms = tracker.render(performance.now());
        if (ms !== null) {
          this.samples.add('echo', ms);
        }
      })
    ];
    widget.onDidDispose(() => {
      listeners.forEach((listener) => listener.dispose());
      this.trackers.delete(terminal);
      if (this.lastTerminal === terminal) {
        this.lastTerminal = undefined;
      }
    });
  }

  private watchLongTasks(visible: () => boolean): void {
    try {
      new PerformanceObserver((list) => {
        if (visible()) {
          list.getEntries().forEach((entry) => this.samples.add('longTask', entry.duration));
        }
      }).observe({ type: 'longtask' });
    } catch {
      // Sem `longtask` no navegador: segue só com as teclas.
    }
  }

  private context(): FluencyContext {
    const size = { viewWidth: window.innerWidth, viewHeight: window.innerHeight, dpr: window.devicePixelRatio };
    const term = this.lastTerminal?.term;
    return term ? { ...size, cols: term.cols, rows: term.rows, webgl: this.lastTerminal?.webglAddon ? 1 : 0 } : size;
  }

  /** Antes do intervalo as amostras ficam. Com várias abas, o main guarda só o primeiro relatório dele. */
  private report(): void {
    const now = performance.now();
    if (now - this.lastReportAt < REPORT_EVERY_MS || this.samples.keys < MIN_KEYS) {
      return;
    }
    const report = this.samples.flush(this.context());
    if (report) {
      this.lastReportAt = now;
      this.bridge?.report(report);
    }
  }
}
