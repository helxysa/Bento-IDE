import { useMemo, useState } from 'react';
import { type WorkspaceMentionCandidate } from '../../../../shared/contracts/chat-ipc';
import { type ListNavigationState, useListNavigation } from './useListNavigation';

const TRAILING_AT_REGEX = /(?:^|\s)@([^\s]*)$/;

export function extractTrailingAtQuery(draft: string): string | null {
  const match = TRAILING_AT_REGEX.exec(draft);
  return match ? (match[1] ?? '') : null;
}

function resolveCandidates(
  candidates: ReadonlyArray<WorkspaceMentionCandidate>,
  fallbackFiles: ReadonlyArray<string>,
  query: string
): ReadonlyArray<WorkspaceMentionCandidate> {
  // Com texto digitado, "sem resultado" é uma resposta válida: nunca mostrar sugestões não relacionadas.
  if (candidates.length > 0 || query.length > 0) {
    return candidates;
  }
  return (fallbackFiles.length > 0 ? fallbackFiles : ['README.md', 'src/']).map((entry) => ({
    kind: entry.endsWith('/') ? ('folder' as const) : ('file' as const),
    relativePath: entry
  }));
}

export interface MentionAutocompleteInput {
  readonly draftText: string;
  readonly candidates: ReadonlyArray<WorkspaceMentionCandidate>;
  readonly fallbackFiles: ReadonlyArray<string>;
  readonly setDraftText: (value: string) => void;
  readonly addMention: (kind: 'file' | 'folder', relativePath: string) => void;
}

export interface MentionAutocompleteState extends ListNavigationState {
  readonly open: boolean;
  readonly query: string;
  readonly items: ReadonlyArray<WorkspaceMentionCandidate>;
  readonly select: (kind: 'file' | 'folder', relativePath: string) => void;
  readonly toggleManual: () => void;
  readonly closeManual: () => void;
}

export function useMentionAutocomplete(input: MentionAutocompleteInput): MentionAutocompleteState {
  const { draftText, candidates, fallbackFiles, setDraftText, addMention } = input;
  const [manualOpen, setManualOpen] = useState(false);
  const inlineQuery = extractTrailingAtQuery(draftText);
  const open = manualOpen || inlineQuery !== null;
  const items = useMemo(
    () => resolveCandidates(candidates, fallbackFiles, inlineQuery ?? ''),
    [candidates, fallbackFiles, inlineQuery]
  );

  const select = (kind: 'file' | 'folder', relativePath: string) => {
    addMention(kind, relativePath);
    if (inlineQuery !== null) {
      setDraftText(draftText.replace(TRAILING_AT_REGEX, ' ').trimStart());
    }
    setManualOpen(false);
  };

  const navigation = useListNavigation({
    enabled: open,
    count: items.length,
    onConfirm: (index) => {
      const picked = items[index];
      if (picked) {
        select(picked.kind, picked.relativePath);
      }
    },
    onEscape: () => {
      if (manualOpen) {
        setManualOpen(false);
      } else {
        setDraftText(draftText.replace(TRAILING_AT_REGEX, ' ').trimStart());
      }
    }
  });

  return {
    ...navigation,
    open,
    query: inlineQuery ?? '',
    items,
    select,
    toggleManual: () => setManualOpen((prev) => !prev),
    closeManual: () => setManualOpen(false)
  };
}
