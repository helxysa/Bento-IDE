import { useMemo } from 'react';
import { type SlashAutocompleteItem } from '../../../../shared/contracts/chat-ipc';
import { filterSlashItems } from '../components/ComposerAutocompletePopover';
import { type ListNavigationState, useListNavigation } from './useListNavigation';

export interface SlashAutocompleteState extends ListNavigationState {
  readonly matches: ReadonlyArray<SlashAutocompleteItem>;
  readonly open: boolean;
  readonly applyItem: (item: SlashAutocompleteItem) => void;
}

export function extractSlashQuery(draft: string): string | null {
  if (!draft.startsWith('/') || draft.includes(' ')) {
    return null;
  }
  return draft;
}

export function useSlashAutocomplete(
  draftText: string,
  items: ReadonlyArray<SlashAutocompleteItem>,
  setDraftText: (value: string) => void
): SlashAutocompleteState {
  const query = extractSlashQuery(draftText);
  const matches = useMemo(
    () => (query === null ? [] : filterSlashItems(items, query)),
    [items, query]
  );
  const open = query !== null && matches.length > 0;

  const applyItem = (item: SlashAutocompleteItem) => {
    setDraftText(item.kind === 'skill' ? `${item.trigger} ` : item.trigger);
  };

  const navigation = useListNavigation({
    enabled: open,
    count: matches.length,
    canConfirm: (index) => draftText.trim() !== matches[index]?.trigger,
    onConfirm: (index) => {
      const picked = matches[index];
      if (picked) {
        applyItem(picked);
      }
    },
    onEscape: () => setDraftText('')
  });

  return { ...navigation, matches, open, applyItem };
}
