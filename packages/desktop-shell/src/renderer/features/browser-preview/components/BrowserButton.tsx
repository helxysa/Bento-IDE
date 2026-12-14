import { Globe } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';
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
    <ToolbarButton
      icon={<Globe size={12} strokeWidth={1.6} />}
      label="Navegador"
      title={activity.unseen ? 'O Claude abriu uma página: ver no navegador da aba' : 'Abrir o navegador da aba (ao vivo)'}
      onClick={() => {
        activity.clear();
        onOpen();
      }}
      testId="open-browser-button"
      badge={
        activity.unseen ? (
          <span
            data-testid="browser-activity-dot"
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-violet-300"
          />
        ) : null
      }
    />
  );
}
