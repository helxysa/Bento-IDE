import { type LeftoverChoice, type TabLeftoversDto } from '@bento/core-domain';

/** O aviso só interrompe o fechamento quando há algo solto para decidir, ou quando não deu para conferir. */
export function needsReview(list: TabLeftoversDto): boolean {
  return !list.ok || list.items.some((item) => !item.attached);
}

/** Sem porta pode ser um programa que a pessoa abriu pela aba (navegador, editor): vem desmarcado. */
export function initialChecked(list: TabLeftoversDto): number[] {
  return list.items.filter((item) => !item.attached && item.ports.length > 0 && item.usedBy.length === 0).map((item) => item.pid);
}

export function choiceOf(list: TabLeftoversDto, checked: ReadonlyArray<number>): LeftoverChoice | undefined {
  return checked.length > 0 ? { ticket: list.ticket, pids: checked } : undefined;
}

export function closeButtonLabel(list: TabLeftoversDto, checked: number): string {
  if (!list.ok) {
    return 'Fechar mesmo assim';
  }
  return checked > 0 ? 'Desligar e fechar' : 'Fechar e manter';
}
