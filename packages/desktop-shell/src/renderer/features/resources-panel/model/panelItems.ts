import { type ServerDto } from '@bento/core-domain';

const SHOWN_TABS = 2;

const usedByTab = (item: ServerDto, tabId: string | null) => item.tabs.some((tab) => tab.id === tabId);

/** Primeiro o que a aba aberta usa; o que é de aba fechada ou sem dono fica no fim. */
export function sortServers(items: ReadonlyArray<ServerDto>, activeTabId: string | null): ServerDto[] {
  const rank = (item: ServerDto) => (item.orphan ? 2 : usedByTab(item, activeTabId) ? 0 : 1);
  return [...items].sort((a, b) => rank(a) - rank(b));
}

export function tabsLabel(item: ServerDto, activeTabId: string | null): string {
  if (item.tabs.length === 0) {
    return 'sem aba';
  }
  const ordered = [...item.tabs].sort((a, b) => Number(b.id === activeTabId) - Number(a.id === activeTabId));
  const rest = ordered.length - SHOWN_TABS;
  return `${ordered.slice(0, SHOWN_TABS).map((tab) => tab.title).join(', ')}${rest > 0 ? ` +${rest}` : ''}`;
}

/** Desliga direto só o que é apenas da aba aberta. */
export function needsConfirm(item: ServerDto, activeTabId: string | null): boolean {
  return item.orphan || item.tabs.some((tab) => tab.id !== activeTabId);
}

/** O que a lateral não mostra na linha: tipo, memória, abas e pasta. */
export function itemHint(item: ServerDto, activeTabId: string | null, memory: string): string {
  return `${[item.name, memory, tabsLabel(item, activeTabId)].filter(Boolean).join(' · ')}\n${item.folder}`;
}

/** O que a confirmação diz antes de mexer num servidor que outra aba usa (R90, R92). */
export function confirmText(pending: { readonly kind: 'stop' | 'restart'; readonly item: ServerDto } | null) {
  const tabs = pending?.item.tabs.map((tab) => tab.title).join(', ');
  const verb = pending?.kind === 'restart' ? 'Reiniciar' : 'Desligar';
  return {
    title: `${verb} "${pending?.item.title ?? ''}"?`,
    description: pending?.item.orphan || !tabs ? 'A aba que subiu este servidor já fechou ou não foi identificada.' : `Usado por ${tabs}.`,
    confirmLabel: verb
  };
}

export function usedBytes(items: ReadonlyArray<ServerDto>): number {
  return items.reduce((total, item) => total + item.memoryBytes, 0);
}

export function copyText(item: ServerDto): string {
  const addresses = item.ports.map((port) => `http://localhost:${port}`);
  const tabs = item.tabs.map((tab) => tab.title).join(', ');
  return [item.title, item.name, ...addresses, item.folder, tabs].filter(Boolean).join(' · ');
}
