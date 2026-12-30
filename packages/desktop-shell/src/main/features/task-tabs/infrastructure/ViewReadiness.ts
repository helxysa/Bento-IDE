import { type ReadyStage } from '../../../../shared/contracts/claude-panel-ipc';
import { type TimingSink } from '../../../shared/timing';

/** Aviso depois disso já não é da abertura (ex.: a pessoa ligou o CLI minutos depois). */
const OPENING_LIMIT_MS = 60_000;

export type ActivationKind = 'warm' | 'cold' | 'preloaded';

interface Entry {
  readonly done: Set<ReadyStage>;
  click: { readonly at: number; readonly kind: 'cold' | 'preloaded' } | null;
  readonly logged: Set<ReadyStage>;
}

/** Tempo do clique na aba até a IDE (e o CLI) ficarem prontos; só nome e duração vão para o log (R64). */
export class ViewReadiness {
  private readonly entries = new Map<string, Entry>();

  public constructor(private readonly timing?: TimingSink, private readonly now: () => number = Date.now) {}

  public mounted(tabId: string): void {
    this.entries.set(tabId, { done: new Set(), click: null, logged: new Set() });
  }

  public forget(tabId: string): void {
    this.entries.delete(tabId);
  }

  public activated(tabId: string, kind: ActivationKind, clickedAt: number): void {
    this.leave(tabId);
    const entry = this.entries.get(tabId);
    if (!entry || kind === 'warm') {
      return;
    }
    entry.click = { at: clickedAt, kind };
    entry.done.forEach((stage) => this.log(entry, stage));
  }

  /** Fora da aba a view não desenha: o clique pendente das outras não mede mais nada. */
  public leave(except?: string): void {
    this.entries.forEach((entry, tabId) => {
      if (tabId !== except) {
        entry.click = null;
      }
    });
  }

  public report(tabId: string, stage: ReadyStage): void {
    const entry = this.entries.get(tabId);
    if (entry && !entry.done.has(stage)) {
      entry.done.add(stage);
      this.log(entry, stage, this.now());
    }
  }

  /** Sem `readyAt` a etapa já estava pronta no clique: espera zero. */
  private log(entry: Entry, stage: ReadyStage, readyAt?: number): void {
    if (!entry.click || entry.logged.has(stage) || (readyAt ?? entry.click.at) - entry.click.at > OPENING_LIMIT_MS) {
      return;
    }
    entry.logged.add(stage);
    this.timing?.(`view.${stage}_ready.${entry.click.kind}`, readyAt === undefined ? 0 : readyAt - entry.click.at);
  }
}
