import { type TabProcess } from './TabProcessItems';

export interface StoppableProcess {
  readonly pid: number;
  readonly startTime: number;
  readonly name: string;
}

const KEPT = 3;

/**
 * O que foi mostrado à pessoa: só isso pode ser desligado depois, conferindo o instante de início, e
 * não uma leitura nova (o `pid` pode ter sido reaproveitado).
 */
export class LeftoverTickets {
  private readonly issued = new Map<string, ReadonlyMap<number, ReadonlyArray<StoppableProcess>>>();
  private count = 0;

  public issue(items: ReadonlyArray<TabProcess>): string {
    this.count += 1;
    const ticket = `l${this.count}`;
    const detached = items.filter((item) => item.detached);
    this.issued.set(ticket, new Map(detached.map((item) => [item.pid, item.tree.map((process) => ({ ...process, name: item.name }))])));
    for (const old of [...this.issued.keys()].slice(0, -KEPT)) {
      this.issued.delete(old);
    }
    return ticket;
  }

  /** Os processos dos itens escolhidos; o ticket vale uma vez. */
  public take(ticket: string, pids: ReadonlyArray<number>): StoppableProcess[] {
    const items = this.issued.get(ticket);
    this.issued.delete(ticket);
    return pids.flatMap((pid) => items?.get(pid) ?? []);
  }
}
