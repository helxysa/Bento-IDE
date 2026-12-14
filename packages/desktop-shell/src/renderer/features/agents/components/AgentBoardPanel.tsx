import { type AgentBoardWorkspace } from '../hooks/useAgentBoardRoute';
import { useAgentsOverview } from '../hooks/useAgentsOverview';
import { type AgentTarget } from '../types';
import { AgentBoardErrorBoundary } from './AgentBoardErrorBoundary';
import { AgentBoardView } from './AgentBoardView';

export interface AgentBoardPanelProps {
  readonly workspace: AgentBoardWorkspace;
  readonly onSelect: (target: AgentTarget) => void;
}

/** Quadro do workspace sem cabeçalho: ocupa a área onde estiver (página inteira ou conteúdo da IDE). */
export function AgentBoardPanel({ workspace, onSelect }: AgentBoardPanelProps) {
  const { overview, error } = useAgentsOverview(true);
  return (
    <div data-testid="agent-board-panel" className="relative flex h-full min-h-0 w-full flex-col text-[11px]">
      {error ? <p role="alert" className="shrink-0 truncate px-3 py-1 text-rose-300">{error}</p> : null}
      <div className="min-h-0 flex-1">
        <AgentBoardErrorBoundary key={workspace.id}>
          <AgentBoardView workspaceId={workspace.id} overview={overview} onSelect={onSelect} />
        </AgentBoardErrorBoundary>
      </div>
    </div>
  );
}
