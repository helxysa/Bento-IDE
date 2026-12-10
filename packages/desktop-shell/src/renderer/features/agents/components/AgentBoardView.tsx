import { type AgentsOverviewDto } from '@bento/core-domain';
import { useAgentBoardStore } from '../hooks/useAgentBoardStore';
import { useExcalidrawLib } from '../hooks/useExcalidrawLib';
import { type AgentTarget } from '../types';
import { AgentBoardCanvas } from './AgentBoardCanvas';

export interface AgentBoardViewProps {
  readonly workspaceId: string;
  readonly overview: AgentsOverviewDto | null;
  readonly onSelect: (target: AgentTarget) => void;
}

/** Visão "Quadro": abre o Excalidraw e o arquivo do workspace; se a leitura falha, nada é gravado por cima. */
export function AgentBoardView({ workspaceId, overview, onSelect }: AgentBoardViewProps) {
  const { lib, error } = useExcalidrawLib();
  const store = useAgentBoardStore(workspaceId);
  const failure = error ?? (store.load.status === 'error' ? store.load.message : null);

  if (failure) {
    return <p role="alert" className="p-3 text-rose-300">{failure}</p>;
  }
  if (!lib || store.load.status !== 'ready') {
    return <p className="p-3 text-zinc-500">Abrindo quadro…</p>;
  }
  return (
    <div className="relative h-full">
      <AgentBoardCanvas
        lib={lib}
        workspaceId={workspaceId}
        scene={store.load.scene}
        overview={overview}
        onSelect={onSelect}
        onSceneChange={store.scheduleSave}
      />
      {store.saveError ? (
        <p role="alert" className="absolute bottom-2 left-2 rounded-md border border-white/[0.08] bg-[#1b1d23] px-2 py-1 text-rose-300">
          {store.saveError}
        </p>
      ) : null}
    </div>
  );
}
