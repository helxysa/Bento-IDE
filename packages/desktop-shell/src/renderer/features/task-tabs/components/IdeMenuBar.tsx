import { useEffect, useRef, useState } from 'react';

export interface IdeMenuActions {
  readonly onNewTab: () => void;
  readonly onToggleTerminal: () => void;
  readonly onBackToOverview: () => void;
  readonly onOpenSearch: () => void;
  readonly onToggleChat: () => void;
  readonly onOpenReview: () => void;
  readonly onOpenAccounts: () => void;
  readonly onOpenDiagnostics: () => void;
  readonly onMenuOpenChange?: (open: boolean) => void;
}

interface MenuEntry {
  readonly label: string;
  readonly shortcut?: string;
  readonly opensOverlay?: boolean;
  readonly onClick: () => void;
}

interface MenuGroup {
  readonly id: string;
  readonly label: string;
  readonly items: ReadonlyArray<MenuEntry>;
}

function buildMenuGroups(actions: IdeMenuActions): ReadonlyArray<MenuGroup> {
  return [
    {
      id: 'file',
      label: 'File',
      items: [
        { label: 'Nova Aba (Worktree)', shortcut: 'Ctrl+B C', onClick: actions.onNewTab },
        { label: 'Workspaces Overview', onClick: actions.onBackToOverview, opensOverlay: true }
      ]
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { label: 'Buscar no Projeto', shortcut: 'Ctrl+K', onClick: actions.onOpenSearch, opensOverlay: true }
      ]
    },
    {
      id: 'selection',
      label: 'Selection',
      items: [
        { label: 'Busca Rápida', shortcut: 'Shift+Shift', onClick: actions.onOpenSearch, opensOverlay: true }
      ]
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { label: 'Alternar Bento Chat', onClick: actions.onToggleChat },
        { label: 'Revisar Alterações (Diff)', onClick: actions.onOpenReview, opensOverlay: true },
        { label: 'Contas Claude', shortcut: 'Ctrl+,', onClick: actions.onOpenAccounts, opensOverlay: true },
        { label: 'Logs e Diagnóstico', onClick: actions.onOpenDiagnostics, opensOverlay: true }
      ]
    },
    {
      id: 'go',
      label: 'Go',
      items: [
        { label: 'Ir para Arquivo / Ação', shortcut: 'Ctrl+K', onClick: actions.onOpenSearch, opensOverlay: true }
      ]
    },
    {
      id: 'run',
      label: 'Run',
      items: [
        { label: 'Nova Aba de Execução', shortcut: 'Ctrl+B C', onClick: actions.onNewTab }
      ]
    },
    {
      id: 'terminal',
      label: 'Terminal',
      items: [
        { label: 'Alternar Terminal Integrado', shortcut: 'Ctrl+J', onClick: actions.onToggleTerminal },
        { label: 'Nova Aba Isolada (Worktree)', shortcut: 'Ctrl+B C', onClick: actions.onNewTab }
      ]
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        { label: 'Logs e Diagnóstico', onClick: actions.onOpenDiagnostics, opensOverlay: true },
        { label: 'Contas Claude', onClick: actions.onOpenAccounts, opensOverlay: true }
      ]
    }
  ];
}

export function IdeMenuBar(actions: IdeMenuActions) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const { onMenuOpenChange } = actions;

  useEffect(() => {
    if (!openMenuId) {
      return undefined;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
        onMenuOpenChange?.(false);
      }
    };
    const handleOutside = (event: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
        onMenuOpenChange?.(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleOutside);
    };
  }, [openMenuId, onMenuOpenChange]);

  const groups = buildMenuGroups(actions);

  const toggleMenu = (menuId: string) => {
    const next = openMenuId === menuId ? null : menuId;
    setOpenMenuId(next);
    onMenuOpenChange?.(next !== null);
  };

  return (
    <div ref={barRef} className="bento-no-drag flex items-center gap-0.5">
      {groups.map((group) => {
        const isOpen = openMenuId === group.id;
        return (
          <div key={group.id} className="relative">
            <button
              type="button"
              data-testid={`ide-menu-${group.id}`}
              onClick={() => toggleMenu(group.id)}
              onMouseEnter={() => {
                if (openMenuId !== null) {
                  setOpenMenuId(group.id);
                }
              }}
              className={`cursor-pointer rounded px-2 py-0.5 text-[11px] font-normal transition-colors ${
                isOpen
                  ? 'bg-white/[0.12] text-zinc-100'
                  : 'text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-200'
              }`}
            >
              {group.label}
            </button>

            {isOpen ? (
              <div
                role="menu"
                className="absolute left-0 top-7 z-50 w-52 rounded-xl border border-white/[0.1] bg-[#22252d] p-1 shadow-2xl"
              >
                {group.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenuId(null);
                      if (!item.opensOverlay) {
                        onMenuOpenChange?.(false);
                      }
                      item.onClick();
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.08]"
                  >
                    <span>{item.label}</span>
                    {item.shortcut ? (
                      <span className="text-[10px] text-zinc-500">{item.shortcut}</span>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
