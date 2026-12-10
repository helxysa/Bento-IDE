import { Workflow } from 'lucide-react';

/** Abre a Central de Agentes (visão de todas as sessões do Claude CLI por workspace). */
export function AgentsButton({ onOpen }: { readonly onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title="Agentes"
      aria-label="Agentes"
      data-testid="open-agents-button"
      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-zinc-100"
    >
      <Workflow size={12} strokeWidth={1.6} />
    </button>
  );
}
