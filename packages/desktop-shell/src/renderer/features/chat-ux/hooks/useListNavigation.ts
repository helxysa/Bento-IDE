import { type KeyboardEvent, useState } from 'react';

export interface ListNavigationOptions {
  readonly enabled: boolean;
  readonly count: number;
  /** Pode confirmar o item ativo? (ex.: ignora quando o texto já é exatamente o comando). */
  readonly canConfirm?: (index: number) => boolean;
  readonly onConfirm: (index: number) => void;
  readonly onEscape: () => void;
}

export interface ListNavigationState {
  readonly activeIndex: number;
  readonly setActiveIndex: (index: number) => void;
  readonly resetIndex: () => void;
  /** Retorna true quando a tecla foi consumida pela lista. */
  readonly handleKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
}

export function useListNavigation({
  enabled,
  count,
  canConfirm,
  onConfirm,
  onEscape
}: ListNavigationOptions): ListNavigationState {
  const [index, setIndex] = useState(0);
  const activeIndex = Math.min(index, Math.max(0, count - 1));

  const confirmAction = (key: string): (() => void) | null => {
    if ((key !== 'Tab' && key !== 'Enter') || count === 0) {
      return null;
    }
    if (canConfirm && !canConfirm(activeIndex)) {
      return null;
    }
    return () => onConfirm(activeIndex);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!enabled) {
      return false;
    }
    const simpleActions: Record<string, () => void> = {
      ArrowDown: () => setIndex((activeIndex + 1) % Math.max(1, count)),
      ArrowUp: () => setIndex((activeIndex - 1 + count) % Math.max(1, count)),
      Escape: onEscape
    };
    const action = simpleActions[event.key] ?? confirmAction(event.key);
    if (!action) {
      return false;
    }
    event.preventDefault();
    action();
    return true;
  };

  return { activeIndex, setActiveIndex: setIndex, resetIndex: () => setIndex(0), handleKeyDown };
}
