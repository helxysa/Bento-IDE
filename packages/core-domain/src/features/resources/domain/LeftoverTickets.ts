import { type TabProcess } from './TabProcessItems';

export interface StoppableProcess {
  readonly pid: number;
  readonly startTime: number;
  readonly name: string;
}

/**
 * O que foi mostrado à pessoa: só isso pode ser desligado depois, conferindo o instante de início, e
 * não uma leitura nova (o `pid` pode ter sido reaproveitado).
 */
export class LeftoverTickets {
  private readonly issued = new Map<string, ReadonlyMap<number, ReadonlyArray<StoppableProcess>>>();
  private count = 0;

  /**
   * O fechamento guarda 3, só o solto, e cada um vale uma vez. O painel guarda 2, inclui o preso ao
   * terminal e desliga vários da mesma lista (o instante de início já protege o `pid`).
   */
  public constructor(private readonly options: { readonly attached?: boolean; readonly kept?: number; readonly reusable?: boolean } = {}) {}

  public issue(items: ReadonlyArray<TabProcess>): string {
    this.count += 1;
    const ticket = `l${this.count}`;
    const stoppable = items.filter((item) => this.options.attached || item.detached);
    this.issued.set(ticket, new Map(stoppable.map((item) => [item.pid, item.tree.map((process) => ({ ...process, name: item.name }))])));
    for (const old of [...this.issued.keys()].slice(0, -(this.options.kept ?? 3))) {
      this.issued.delete(old);
    }
    return ticket;
  }

  /** `pid:início` do que foi mostrado e não está entre os escolhidos. */
  public keptBy(ticket: string, pids: ReadonlyArray<number>): string[] {
    const items = [...(this.issued.get(ticket) ?? [])].filter(([pid]) => !pids.includes(pid));
    return items.map(([pid, tree]) => `${pid}:${tree[0]?.startTime}`);
  }

  public has(ticket: string): boolean {
    return this.issued.has(ticket);
  }

  /** Os processos dos itens escolhidos. */
  public take(ticket: string, pids: ReadonlyArray<number>): StoppableProcess[] {
    const items = this.issued.get(ticket);
    if (!this.options.reusable) {
      this.issued.delete(ticket);
    }
    return pids.flatMap((pid) => items?.get(pid) ?? []);
  }
}
