import { useEffect, useMemo, useState } from 'react';
import { type AgentNodeDto, type AgentsOverviewDto } from '@bento/core-domain';
import { useAgentsOverview } from '../hooks/useAgentsOverview';
import { useTabsMemory } from '../hooks/useTabsMemory';
import { type AgentTarget } from '../types';
import { AgentFlowLane } from './AgentFlowLane';

export interface AgentsCenterModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSelect: (target: AgentTarget) => void;
}

function countActive(overview: AgentsOverviewDto | null): number {
  return (overview?.workspaces ?? [])
    .flatMap((workspace) => workspace.projects)
    .flatMap((project) => project.agents)
    .filter(isActive).length;
}

function isActive(agent: AgentNodeDto): boolean {
  return agent.status === 'active';
}

function EmptyState() {
  return (
    <p className="rounded-md border border-dashed border-white/[0.08] px-4 py-6 text-center text-zinc-500">
      Nenhum agente ativo; abra o Claude CLI numa aba para ele aparecer aqui, ou clique num workspace para entrar
    </p>
  );
}

/** Central de Agentes: as abas abertas de cada workspace, com o mesmo nome e a mesma ordem da barra de abas. */
export function AgentsCenterModal({ open, onClose, onSelect }: AgentsCenterModalProps) {
  const { overview, error } = useAgentsOverview(open);
  const memory = useTabsMemory(open);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 2000);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const active = useMemo(() => countActive(overview), [overview]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Central de Agentes"
      data-testid="agents-center-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex h-[min(84vh,calc(100vh-2rem))] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] text-[11px] shadow-2xl"
      >
        <header className="flex h-9 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1.5">
          <span className="flex h-6 shrink-0 items-center rounded-md bg-violet-300 px-2.5 font-medium text-zinc-900">Agentes</span>
          <span
            className="flex h-6 flex-1 items-center gap-1.5 px-2.5 text-zinc-300"
            data-testid="agents-active-count"
          >
            Ativos <span className="text-emerald-400">{active}</span>
          </span>
          <button
            type="button"
            aria-label="Fechar Central de Agentes"
            onClick={onClose}
            className="h-6 w-6 shrink-0 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {error ? <p role="alert" className="text-rose-300">{error}</p> : null}
          {overview && active === 0 ? <EmptyState /> : null}
          {/* Sem agente ativo o workspace continua aqui: clicar no nome dele ou do projeto entra mesmo assim. */}
          {overview?.workspaces.map((workspace) => (
            <AgentFlowLane key={workspace.workspaceId} workspace={workspace} now={now} memory={memory} onSelect={onSelect} />
          ))}
        </div>
      </div>
    </div>
  );
}
