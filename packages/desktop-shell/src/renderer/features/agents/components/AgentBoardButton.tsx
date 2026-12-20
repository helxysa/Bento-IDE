import { Shapes } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';

export interface AgentBoardButtonProps {
  readonly open: boolean;
  readonly onToggle: () => void;
}

/** Alterna o quadro do workspace na área da IDE: clicar de novo volta para a aba de antes. */
export function AgentBoardButton({ open, onToggle }: AgentBoardButtonProps) {
  return (
    <ToolbarButton
      icon={<Shapes size={12} strokeWidth={1.6} />}
      label="Quadro"
      title={open ? 'Voltar para a aba' : 'Quadro do workspace'}
      active={open}
      onClick={onToggle}
      testId="open-agent-board-button"
    />
  );
}
