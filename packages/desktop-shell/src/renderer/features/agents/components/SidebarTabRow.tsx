import { type AgentNodeDto, type TabMemoryDto } from '@bento/core-domain';
import { FOCUS_RING } from '../../../shared/ui';
import { tabRowHint } from './sidebarHint';

export interface SidebarTabRowProps {
  readonly agent: AgentNodeDto;
  readonly current: boolean;
  readonly memory?: TabMemoryDto | undefined;
  readonly onSelect: () => void;
}

/** Uma aba do projeto, com o mesmo nome da barra; bolinha verde = Claude rodando. */
export function SidebarTabRow({ agent, current, memory, onSelect }: SidebarTabRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`sidebar-tab-${agent.tabId}`}
      title={tabRowHint(agent, memory)}
      {...(current ? { 'aria-current': 'page' as const } : {})}
      className={`flex h-8 w-full cursor-pointer items-center gap-1.5 rounded-md pl-10 pr-2 text-left hover:bg-white/[0.05] ${current ? 'bg-white/[0.07] text-zinc-100' : 'text-zinc-400'} ${FOCUS_RING}`}
    >
      <span aria-hidden="true" className={`text-[8px] ${agent.status === 'active' ? 'text-emerald-400' : 'text-zinc-600'}`}>●</span>
      <span className="truncate">{agent.title}</span>
    </button>
  );
}
