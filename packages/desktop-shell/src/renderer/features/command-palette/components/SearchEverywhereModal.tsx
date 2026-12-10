import { type KeyboardEvent, useEffect, useRef } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { type CommandPaletteState } from '../hooks/useCommandPalette';

export interface SearchEverywhereModalProps {
  readonly palette: CommandPaletteState;
}

export function SearchEverywhereModal({ palette }: SearchEverywhereModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (palette.open) {
      inputRef.current?.focus();
    }
  }, [palette.open]);

  if (!palette.open) {
    return null;
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      palette.closePalette();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      palette.moveSelection(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      palette.moveSelection(-1);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      palette.executeSelected();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida"
      data-testid="search-everywhere-modal"
      onClick={palette.closePalette}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#1e2026] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-3">
          <Search size={15} strokeWidth={1.6} className="shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={palette.query}
            onChange={(event) => palette.setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar ações, contas Claude, workspaces ou projetos..."
            data-testid="search-everywhere-input"
            className="w-full bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <kbd className="shrink-0 rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
            Esc
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {palette.results.length === 0 ? (
            <p
              data-testid="search-everywhere-empty"
              className="px-4 py-8 text-center text-xs text-zinc-500"
            >
              Nenhuma opção encontrada para &ldquo;{palette.query}&rdquo;.
            </p>
          ) : (
            <ul role="listbox" className="space-y-0.5">
              {palette.results.map((action, index) => {
                const isSelected = index === palette.selectedIndex;
                return (
                  <li key={action.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      data-testid={`palette-item-${action.id}`}
                      onMouseEnter={() => palette.selectIndex(index)}
                      onClick={() => palette.executeAction(action)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-white/[0.1] text-zinc-100'
                          : 'text-zinc-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-medium">{action.title}</span>
                          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                            {action.category}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {action.subtitle}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {action.shortcut ? (
                          <span className="text-[11px] text-zinc-500">{action.shortcut}</span>
                        ) : null}
                        {isSelected ? (
                          <CornerDownLeft size={12} strokeWidth={1.6} className="text-zinc-400" />
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-white/[0.06] bg-[#1b1d23] px-4 py-2 text-[10px] text-zinc-500">
          <span>↑↓ navegar • Enter abrir</span>
          <span>Ctrl+K ou Shift+Shift</span>
        </footer>
      </div>
    </div>
  );
}
