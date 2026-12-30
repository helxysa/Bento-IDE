import { type AgentNodeDto, type TabMemoryDto } from '@bento/core-domain';
import { FOCUS_RING, useTabHover } from '../../../shared/ui';
import { tabRowHint } from './sidebarHint';

/** Cor que marca onde a pessoa está: a do workspace, ou o violeta do app. */
export interface SidebarAccent {
  readonly line: string;
  readonly tint: string;
}

export interface SidebarTabRowProps {
  readonly accent: SidebarAccent;
  readonly projectId: string;
  readonly folder?: string | undefined;
  readonly agent: AgentNodeDto;
  readonly current: boolean;
  readonly memory?: TabMemoryDto | undefined;
  readonly onSelect: () => void;
}

/** Uma aba do projeto, com o mesmo nome da barra; bolinha verde = Claude rodando. */
export function SidebarTabRow({ agent, current, memory, onSelect, accent, folder, projectId }: SidebarTabRowProps) {
  const hover = useTabHover(projectId, agent.tabId, current);
  return (
    <button
      type="button"
      {...hover}
      onClick={onSelect}
      data-testid={`sidebar-tab-${agent.tabId}`}
      title={tabRowHint(agent, memory, folder)}
      {...(current ? { 'aria-current': 'page' as const } : {})}
      className={`relative flex h-8 w-full cursor-pointer items-center gap-1.5 rounded-md pl-[42px] pr-2 text-left ${current ? `${accent.tint} text-zinc-100` : 'text-zinc-400 hover:bg-white/[0.05]'} ${FOCUS_RING}`}
    >
      {current ? <span aria-hidden="true" className={`absolute left-8 h-3.5 w-[3px] rounded-full ${accent.line}`} /> : null}
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${agent.status === 'active' ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
      <span className="truncate">{agent.title}</span>
    </button>
  );
}
