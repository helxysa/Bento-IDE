import { Globe } from 'lucide-react';
import { useBrowserActivity } from '../hooks/useBrowserActivity';

export interface BrowserButtonProps {
  readonly onOpen: () => void;
  /** Aba ativa: a bolinha é do navegador desta aba. */
  readonly tabId: string | null;
}

/** Abre o navegador da aba como uma aba do editor (fecha pelo X da própria aba, como um arquivo). */
export function BrowserButton({ onOpen, tabId }: BrowserButtonProps) {
  const activity = useBrowserActivity(tabId);
  return (
    <button
      type="button"
      onClick={() => {
        activity.clear();
        onOpen();
      }}
      title={activity.unseen ? 'O Claude abriu uma página: ver no navegador da aba' : 'Abrir o navegador da aba (ao vivo)'}
      aria-label="Navegador"
      data-testid="open-browser-button"
      className="relative inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09]"
    >
      <Globe size={12} strokeWidth={1.6} />
      {activity.unseen ? (
        <span
          data-testid="browser-activity-dot"
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-violet-300"
        />
      ) : null}
    </button>
  );
}
