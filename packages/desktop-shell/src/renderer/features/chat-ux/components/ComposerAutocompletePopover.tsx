import { memo, useEffect, useRef } from 'react';
import {
  type SlashAutocompleteItem,
  type WorkspaceMentionCandidate
} from '../../../../shared/contracts/chat-ipc';
import { basenameOf, dirnameOf, scoreText } from '../../../../shared/search/fuzzyScore';
import { LanguageFileIcon } from '../../../shared/ui';

export interface MentionPickerListProps {
  readonly items: ReadonlyArray<WorkspaceMentionCandidate>;
  readonly activeIndex: number;
  readonly onHover: (index: number) => void;
  readonly onSelect: (kind: 'file' | 'folder', relativePath: string) => void;
}

function useScrollActiveIntoView(activeIndex: number) {
  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);
  return listRef;
}

export const MentionPickerList = memo(function MentionPickerList({
  items,
  activeIndex,
  onHover,
  onSelect
}: MentionPickerListProps) {
  const listRef = useScrollActiveIntoView(activeIndex);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      data-testid="mention-picker-popover"
      className="mb-2 max-h-44 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#1f2229] py-1 shadow-lg"
    >
      {items.map((item, index) => {
        const isActive = index === activeIndex;
        return (
          <button
            key={item.relativePath}
            type="button"
            role="option"
            aria-selected={isActive}
            data-active={isActive}
            data-testid={`mention-option-${item.relativePath}`}
            onMouseEnter={() => onHover(index)}
            onMouseDown={(event) => {
              event.preventDefault();
              onSelect(item.kind, item.relativePath);
            }}
            className={`flex w-full cursor-pointer items-center gap-2 px-2.5 py-1 text-left text-[11px] ${
              isActive ? 'bg-white/[0.07]' : ''
            }`}
          >
            <LanguageFileIcon name={item.relativePath} isFolder={item.kind === 'folder'} size={12} />
            <span className="shrink-0 font-mono text-zinc-100">{basenameOf(item.relativePath)}</span>
            <span className="min-w-0 truncate text-zinc-500" title={item.relativePath}>
              {dirnameOf(item.relativePath) || './'}
            </span>
          </button>
        );
      })}
    </div>
  );
});

export function filterSlashItems(
  items: ReadonlyArray<SlashAutocompleteItem>,
  query: string
): ReadonlyArray<SlashAutocompleteItem> {
  const needle = query.replace(/^\//, '');
  const scored: Array<{ item: SlashAutocompleteItem; score: number }> = [];
  for (const item of items) {
    const byName = scoreText(needle, item.trigger.replace(/^\//, ''));
    const byDescription = scoreText(needle, item.description);
    const score = Math.min(
      byName ?? Number.POSITIVE_INFINITY,
      byDescription === null || byDescription >= 5 ? Number.POSITIVE_INFINITY : byDescription + 4
    );
    if (Number.isFinite(score)) {
      scored.push({ item, score });
    }
  }
  return scored.sort((a, b) => a.score - b.score).map((entry) => entry.item);
}

export interface SlashPickerListProps {
  readonly items: ReadonlyArray<SlashAutocompleteItem>;
  readonly activeIndex: number;
  readonly onHover: (index: number) => void;
  readonly onSelect: (item: SlashAutocompleteItem) => void;
}

export const SlashPickerList = memo(function SlashPickerList({
  items,
  activeIndex,
  onHover,
  onSelect
}: SlashPickerListProps) {
  const listRef = useScrollActiveIntoView(activeIndex);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      data-testid="slash-picker-popover"
      className="mb-2 max-h-44 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#1f2229] py-1 shadow-lg"
    >
      {items.map((item, index) => {
        const isActive = index === activeIndex;
        return (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={isActive}
            data-active={isActive}
            data-testid={`slash-option-${item.trigger}`}
            onMouseEnter={() => onHover(index)}
            onMouseDown={(event) => {
              event.preventDefault();
              onSelect(item);
            }}
            className={`flex w-full cursor-pointer items-baseline gap-2 px-2.5 py-1 text-left text-[11px] ${
              isActive ? 'bg-white/[0.07]' : ''
            }`}
          >
            <span className="shrink-0 font-mono text-zinc-100">{item.trigger}</span>
            <span className="truncate text-zinc-500">{item.description}</span>
          </button>
        );
      })}
    </div>
  );
});
