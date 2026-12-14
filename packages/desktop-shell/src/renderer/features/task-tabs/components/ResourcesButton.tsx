import { Gauge } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';

/** Abre a tela "Recursos" (worktrees e containers do projeto da aba). */
export function ResourcesButton({ onOpen }: { readonly onOpen: () => void }) {
  return (
    <ToolbarButton
      icon={<Gauge size={12} strokeWidth={1.6} />}
      label="Recursos"
      onClick={onOpen}
      testId="open-resources-button"
    />
  );
}
