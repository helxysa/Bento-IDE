import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FuzzyActionMatcher,
  type PaletteAction
} from '@bento/core-domain';

export interface ExecutablePaletteAction extends PaletteAction {
  readonly onExecute: () => void;
}

export interface CommandPaletteState {
  readonly open: boolean;
  readonly query: string;
  readonly selectedIndex: number;
  readonly results: ReadonlyArray<ExecutablePaletteAction>;
  readonly openPalette: () => void;
  readonly closePalette: () => void;
  readonly setQuery: (value: string) => void;
  readonly moveSelection: (delta: number) => void;
  readonly selectIndex: (index: number) => void;
  readonly executeAction: (action: ExecutablePaletteAction) => void;
  readonly executeSelected: () => void;
}

const DOUBLE_SHIFT_WINDOW_MS = 350;
const matcher = new FuzzyActionMatcher();

function matchesModifierShortcut(event: KeyboardEvent, key: string): boolean {
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === key;
}

export function useCommandPalette(
  actions: ReadonlyArray<ExecutablePaletteAction>,
  onOpenChange?: (open: boolean) => void
): CommandPaletteState {
  const [open, setOpen] = useState(false);
  const [query, setQueryState] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const lastShiftUpAt = useRef<number>(0);
  const shiftInterrupted = useRef<boolean>(false);

  const openPalette = useCallback(() => {
    setQueryState('');
    setSelectedIndex(0);
    setOpen(true);
    onOpenChange?.(true);
  }, [onOpenChange]);

  const closePalette = useCallback(() => {
    setOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  const results = useMemo(() => {
    const scored = matcher.match(actions, query);
    const byId = new Map(actions.map((item) => [item.id, item]));
    return scored
      .map((entry) => byId.get(entry.action.id))
      .filter((item): item is ExecutablePaletteAction => item !== undefined);
  }, [actions, query]);

  const setQuery = useCallback((value: string) => {
    setQueryState(value);
    setSelectedIndex(0);
  }, []);

  const moveSelection = useCallback(
    (delta: number) => {
      if (results.length === 0) {
        return;
      }
      setSelectedIndex((current) => (current + delta + results.length) % results.length);
    },
    [results.length]
  );

  const executeAction = useCallback(
    (action: ExecutablePaletteAction) => {
      setOpen(false);
      onOpenChange?.(false);
      action.onExecute();
    },
    [onOpenChange]
  );

  const executeSelected = useCallback(() => {
    const target = results[selectedIndex];
    if (target) {
      executeAction(target);
    }
  }, [results, selectedIndex, executeAction]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (matchesModifierShortcut(event, 'k')) {
        event.preventDefault();
        if (open) {
          closePalette();
        } else {
          openPalette();
        }
        return;
      }
      if (matchesModifierShortcut(event, ',')) {
        const accountsAction = actions.find((item) => item.id === 'open-claude-accounts');
        if (accountsAction) {
          event.preventDefault();
          executeAction(accountsAction);
        }
        return;
      }
      if (event.key === 'Shift') {
        if (!event.repeat) {
          shiftInterrupted.current = false;
        }
        return;
      }
      shiftInterrupted.current = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key !== 'Shift') {
        return;
      }
      if (shiftInterrupted.current) {
        lastShiftUpAt.current = 0;
        return;
      }
      const now = Date.now();
      if (now - lastShiftUpAt.current <= DOUBLE_SHIFT_WINDOW_MS) {
        lastShiftUpAt.current = 0;
        openPalette();
        return;
      }
      lastShiftUpAt.current = now;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [actions, open, openPalette, closePalette, executeAction]);

  return {
    open,
    query,
    selectedIndex,
    results,
    openPalette,
    closePalette,
    setQuery,
    moveSelection,
    selectIndex: setSelectedIndex,
    executeAction,
    executeSelected
  };
}
