import { Shapes } from 'lucide-react';
import { useOpenAgentBoard } from '../hooks/useAgentBoardRoute';

/** Abre o quadro do workspace aberto na IDE (página inteira). */
export function AgentBoardButton() {
  const openBoard = useOpenAgentBoard();
  return (
    <button
      type="button"
      onClick={() => openBoard()}
      title="Quadro do workspace"
      aria-label="Quadro do workspace"
      data-testid="open-agent-board-button"
      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-zinc-100"
    >
      <Shapes size={12} strokeWidth={1.6} />
    </button>
  );
}
