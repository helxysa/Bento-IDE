import { useCoverView, IconCloseButton } from '../../../shared/ui';
import { type WorkspaceDto } from '@bento/core-domain';
import { AgentBoardPanel, type AgentTarget } from '../../agents';

export interface IdeMainAreaProps {
  readonly workspace: WorkspaceDto;
  /** Quadro aberto pelo botão da barra: ocupa a área no lugar da view do Theia. */
  readonly boardOpen: boolean;
  readonly onSelectAgent: (target: AgentTarget) => void;
  readonly error: string | null;
  readonly onClearError: () => void;
  readonly loading: boolean;
  readonly hasTabs: boolean;
}

/** Área abaixo das abas: o Theia fica por cima dela; aqui só aparecem o quadro e os avisos. */
export function IdeMainArea({ workspace, boardOpen, onSelectAgent, error, onClearError, loading, hasTabs }: IdeMainAreaProps) {
  // O aviso fica embaixo da view: sem cobrir, ninguém o vê.
  useCoverView(!boardOpen && error !== null);
  if (boardOpen) {
    return (
      <main className="relative min-w-0 flex-1 bg-[#181a1f]">
        <AgentBoardPanel workspace={workspace} onSelect={onSelectAgent} />
      </main>
    );
  }
  return (
    <main className="relative flex min-w-0 flex-1 items-center justify-center p-6">
      {error ? (
        <div
          role="alert"
          data-testid="task-tabs-error-banner"
          className="flex max-w-lg items-center gap-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          <span>{error}</span>
          <IconCloseButton label="Fechar aviso" size="sm" onClick={onClearError} />
        </div>
      ) : loading ? (
        <p className="text-xs text-zinc-500">Iniciando sessão da IDE e tmux...</p>
      ) : !hasTabs ? (
        <p className="text-xs text-zinc-500">
          Nenhuma aba aberta neste projeto. Clique em &ldquo;+&rdquo; para abrir uma nova aba.
        </p>
      ) : null}
    </main>
  );
}
