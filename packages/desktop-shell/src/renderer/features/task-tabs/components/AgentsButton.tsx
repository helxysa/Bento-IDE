import { Workflow } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';

/** Abre a Central de Agentes (visão de todas as sessões do Claude CLI por workspace). */
export function AgentsButton({ onOpen }: { readonly onOpen: () => void }) {
  return (
    <ToolbarButton
      icon={<Workflow size={12} strokeWidth={1.6} />}
      label="Agentes"
      onClick={onOpen}
      testId="open-agents-button"
    />
  );
}
