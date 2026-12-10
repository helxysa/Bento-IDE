import { useEffect, useRef } from 'react';
import { Layers, Search, Sparkles, Terminal, Workflow, Wrench } from 'lucide-react';

export interface SettingsMenuPopoverProps {
  readonly open: boolean;
  readonly showBackToOverview: boolean;
  readonly onClose: () => void;
  readonly onSelectAction: () => void;
  readonly onOpenAccounts: () => void;
  readonly onOpenSearch: () => void;
  readonly onOpenDiagnostics?: () => void;
  readonly onOpenAgents?: () => void;
  readonly onOpenTools?: () => void;
  readonly onBackToOverview?: () => void;
}

export function SettingsMenuPopover({
  open,
  showBackToOverview,
  onClose,
  onSelectAction,
  onOpenAccounts,
  onOpenSearch,
  onOpenDiagnostics,
  onOpenAgents,
  onOpenTools,
  onBackToOverview
}: SettingsMenuPopoverProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      data-testid="navbar-settings-menu"
      className="bento-no-drag absolute right-0 top-8 z-50 w-60 overflow-hidden rounded-xl border border-white/[0.1] bg-[#22252d] p-1 shadow-2xl"
    >
      <button
        type="button"
        role="menuitem"
        data-testid="settings-menu-accounts"
        onClick={() => {
          onSelectAction();
          onOpenAccounts();
        }}
        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.08]"
      >
        <span className="flex items-center gap-2 font-medium">
          <Sparkles size={13} strokeWidth={1.6} className="text-zinc-400" />
          <span>Contas Claude</span>
        </span>
        <span className="text-[11px] text-zinc-500">Ctrl+,</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-testid="settings-menu-search"
        onClick={() => {
          onSelectAction();
          onOpenSearch();
        }}
        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.08]"
      >
        <span className="flex items-center gap-2 font-medium">
          <Search size={13} strokeWidth={1.6} className="text-zinc-400" />
          <span>Busca Rápida</span>
        </span>
        <span className="text-[11px] text-zinc-500">Ctrl+K</span>
      </button>

      {onOpenAgents ? (
        <button
          type="button"
          role="menuitem"
          data-testid="settings-menu-agents"
          onClick={() => {
            onSelectAction();
            onOpenAgents();
          }}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
        >
          <Workflow size={13} strokeWidth={1.6} className="text-zinc-400" />
          <span>Agentes</span>
        </button>
      ) : null}

      {onOpenTools ? (
        <button
          type="button"
          role="menuitem"
          data-testid="settings-menu-tools"
          onClick={() => {
            onSelectAction();
            onOpenTools();
          }}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
        >
          <Wrench size={13} strokeWidth={1.6} className="text-zinc-400" />
          <span>Ferramentas</span>
        </button>
      ) : null}

      {onOpenDiagnostics ? (
        <button
          type="button"
          role="menuitem"
          data-testid="settings-menu-diagnostics"
          onClick={() => {
            onSelectAction();
            onOpenDiagnostics();
          }}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
        >
          <Terminal size={13} strokeWidth={1.6} className="text-zinc-400" />
          <span>Logs e Diagnóstico</span>
        </button>
      ) : null}

      {showBackToOverview && onBackToOverview ? (
        <>
          <div className="my-1 border-t border-white/[0.07]" />
          <button
            type="button"
            role="menuitem"
            data-testid="settings-menu-workspaces"
            onClick={() => {
              onSelectAction();
              onBackToOverview();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
          >
            <Layers size={13} strokeWidth={1.6} className="text-zinc-400" />
            <span>Workspaces Overview</span>
          </button>
        </>
      ) : null}
    </div>
  );
}
