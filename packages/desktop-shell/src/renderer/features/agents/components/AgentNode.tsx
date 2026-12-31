import { type AgentNodeDto, type TabMemoryDto } from '@bento/core-domain';
import { TabTagLabel } from '../../../shared/ui';
import { agoLabel } from './agentTime';
import { formatMemory, memoryHint } from './memoryLabel';

export interface AgentNodeProps {
  readonly agent: AgentNodeDto;
  readonly now: number;
  /** Lida no ritmo dela (10 s); sem leitura ainda, não aparece. */
  readonly memory?: TabMemoryDto | undefined;
  readonly onSelect: () => void;
}

/** Uma aba aberta do projeto, com o mesmo nome da barra de abas; bolinha verde = Claude rodando. */
export function AgentNode({ agent, now, memory, onSelect }: AgentNodeProps) {
  const ago = agoLabel(agent.lastActivityAt, now);
  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`agent-node-${agent.tabId}`}
      title={agent.conversation ? `${agent.title} — conversa: ${agent.conversation}` : agent.title}
      className="flex w-52 shrink-0 cursor-pointer flex-col gap-0.5 rounded-md border border-white/[0.08] bg-[#1b1d23] px-2.5 py-1.5 text-left hover:bg-white/[0.06]"
    >
      <span className="flex items-center gap-1.5">
        <span className={agent.status === 'active' ? 'text-emerald-400' : 'text-zinc-500'}>●</span>
        <TabTagLabel tag={agent.tag} />
        <span className="truncate text-zinc-100">{agent.title}</span>
      </span>
      <span className="flex items-center gap-1.5 truncate text-zinc-500">
        <span className="truncate">
          aba {agent.tabIndex}
          {agent.branchName ? ` · ${agent.branchName}` : agent.isRootTab ? ' · raiz' : ''}
        </span>
        <span className="ml-auto flex shrink-0 gap-1.5">
          {memory ? <span title={memoryHint(memory)} data-testid={`agent-memory-${agent.tabId}`}>{formatMemory(memory.all)}</span> : null}
          {ago ? <span>{ago}</span> : null}
        </span>
      </span>
    </button>
  );
}
