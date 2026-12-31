import { useSyncExternalStore } from 'react';

/**
 * A lateral pede a aba; quem cria é o "+" da barra, que já sabe perguntar base e repositórios,
 * depois que o projeto pedido termina de carregar.
 */
export interface NewTabName {
  readonly title?: string;
  readonly tag?: string;
}

/** Folga para um workspace frio abrir. Depois disso o pedido é de outra hora: não pode virar aba sozinho. */
const EXPIRES_MS = 60_000;

let pending: { readonly projectId: string; readonly name: NewTabName; readonly at: number } | null = null;
let count = 0;
const listeners = new Set<() => void>();

export function requestNewTab({ projectId, ...name }: NewTabName & { readonly projectId: string }): void {
  pending = { projectId, name, at: Date.now() };
  count += 1;
  listeners.forEach((listener) => listener());
}

export function hasNewTabRequest(projectId: string): boolean {
  return pending?.projectId === projectId && Date.now() - pending.at <= EXPIRES_MS;
}

export function takeNewTabRequest(projectId: string): NewTabName | null {
  if (!pending || !hasNewTabRequest(projectId)) {
    return null;
  }
  const { name } = pending;
  pending = null;
  return name;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Muda a cada pedido. */
export function useNewTabRequested(): number {
  return useSyncExternalStore(subscribe, () => count, () => count);
}
