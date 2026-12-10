import { useState } from 'react';
import { Minus, Search, Settings, Square, X } from 'lucide-react';
import { SettingsMenuPopover } from './SettingsMenuPopover';
import { useWindowControls } from './useWindowControls';

export interface WindowNavbarControlsProps {
  readonly onOpenSearch: () => void;
  readonly onOpenAccounts: () => void;
  readonly onOpenDiagnostics?: () => void;
  readonly onOpenAgents?: () => void;
  readonly onOpenTools?: () => void;
  readonly onMenuOpenChange?: (open: boolean) => void;
  readonly showBackToOverview?: boolean;
  readonly onBackToOverview?: () => void;
}

export function WindowNavbarControls({
  onOpenSearch,
  onOpenAccounts,
  onOpenDiagnostics,
  onOpenAgents,
  onOpenTools,
  onMenuOpenChange,
  showBackToOverview = false,
  onBackToOverview
}: WindowNavbarControlsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const windowControls = useWindowControls();

  const updateMenuOpen = (next: boolean) => {
    setMenuOpen(next);
    onMenuOpenChange?.(next);
  };

  return (
    <div className="bento-no-drag relative flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Busca rápida (Ctrl+K)"
        title="Busca rápida (Ctrl+K ou Shift+Shift)"
        data-testid="navbar-search-button"
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100"
      >
        <Search size={14} strokeWidth={1.6} />
      </button>

      <span className="mx-1 h-3.5 w-px bg-white/[0.09]" aria-hidden="true" />

      <button
        type="button"
        onClick={() => updateMenuOpen(!menuOpen)}
        aria-label="Configurações"
        aria-expanded={menuOpen}
        title="Configurações"
        data-testid="navbar-settings-button"
        className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors ${
          menuOpen
            ? 'bg-white/[0.12] text-zinc-100'
            : 'text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100'
        }`}
      >
        <Settings size={14} strokeWidth={1.6} />
      </button>

      <SettingsMenuPopover
        open={menuOpen}
        showBackToOverview={showBackToOverview}
        onClose={() => updateMenuOpen(false)}
        onSelectAction={() => setMenuOpen(false)}
        onOpenAccounts={onOpenAccounts}
        onOpenSearch={onOpenSearch}
        {...(onOpenDiagnostics ? { onOpenDiagnostics } : {})}
        {...(onOpenAgents ? { onOpenAgents } : {})}
        {...(onOpenTools ? { onOpenTools } : {})}
        {...(onBackToOverview ? { onBackToOverview } : {})}
      />

      <span className="mx-1 h-3.5 w-px bg-white/[0.09]" aria-hidden="true" />

      <button
        type="button"
        onClick={windowControls.minimize}
        aria-label="Minimizar janela"
        data-testid="window-minimize-button"
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100"
      >
        <Minus size={13} strokeWidth={1.6} />
      </button>
      <button
        type="button"
        onClick={windowControls.toggleMaximize}
        aria-label="Maximizar janela"
        data-testid="window-maximize-button"
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100"
      >
        <Square size={11} strokeWidth={1.6} />
      </button>
      <button
        type="button"
        onClick={windowControls.close}
        aria-label="Fechar janela"
        data-testid="window-close-button"
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
      >
        <X size={14} strokeWidth={1.6} />
      </button>
    </div>
  );
}
