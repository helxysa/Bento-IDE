import { ArrowLeft, Minus, Square, X } from 'lucide-react';
import { useWindowControls } from '../../../shared/ui/useWindowControls';
import { type AgentBoardWorkspace } from '../hooks/useAgentBoardRoute';
import { useAgentsOverview } from '../hooks/useAgentsOverview';
import { type AgentTarget } from '../types';
import { AgentBoardView } from './AgentBoardView';

export interface AgentBoardPageProps {
  readonly workspace: AgentBoardWorkspace;
  readonly onBack: () => void;
  readonly onSelect: (target: AgentTarget) => void;
}

const ICON_BUTTON =
  'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100';

/** Página inteira do quadro de um workspace: Excalidraw livre com os agentes dele, salvo por workspace. */
export function AgentBoardPage({ workspace, onBack, onSelect }: AgentBoardPageProps) {
  const { overview, error } = useAgentsOverview(true);
  const windowControls = useWindowControls();
  const windowButtons = [
    { label: 'Minimizar janela', onClick: windowControls.minimize, icon: <Minus size={13} strokeWidth={1.6} /> },
    { label: 'Maximizar janela', onClick: windowControls.toggleMaximize, icon: <Square size={11} strokeWidth={1.6} /> },
    { label: 'Fechar janela', onClick: windowControls.close, icon: <X size={14} strokeWidth={1.6} /> }
  ];

  return (
    <div data-testid="agent-board-page" className="flex h-screen flex-col bg-[#181a1f] text-[11px] text-zinc-200">
      <header className="bento-drag flex h-9 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1.5">
        <button type="button" aria-label="Voltar" title="Voltar" onClick={onBack} className={`bento-no-drag ${ICON_BUTTON}`}>
          <ArrowLeft size={14} strokeWidth={1.6} />
        </button>
        <span className="flex h-6 shrink-0 items-center rounded-md bg-violet-300 px-2.5 font-medium text-zinc-900">Quadro</span>
        <span className="flex-1 truncate px-2.5 text-zinc-300">{workspace.name}</span>
        {error ? <span role="alert" className="truncate text-rose-300">{error}</span> : null}
        <div className="bento-no-drag flex shrink-0 items-center gap-0.5">
          {windowButtons.map((button) => (
            <button key={button.label} type="button" aria-label={button.label} onClick={button.onClick} className={ICON_BUTTON}>
              {button.icon}
            </button>
          ))}
        </div>
      </header>
      <main className="min-h-0 flex-1">
        <AgentBoardView key={workspace.id} workspaceId={workspace.id} overview={overview} onSelect={onSelect} />
      </main>
    </div>
  );
}
