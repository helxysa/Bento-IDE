import { type AgentNodeDto, type TabMemoryDto } from '@bento/core-domain';
import { agoLabel } from './agentTime';
import { formatMemory, memoryHint } from './memoryLabel';

/** Dica da linha: conversa, branch, última atividade e memória (R62, R70). */
export function tabRowHint(agent: AgentNodeDto, memory: TabMemoryDto | undefined, now = Date.now()): string {
  const ago = agoLabel(agent.lastActivityAt, now);
  return [
    agent.conversation ? `${agent.title} — conversa: ${agent.conversation}` : agent.title,
    `aba ${agent.tabIndex}${agent.branchName ? ` · ${agent.branchName}` : agent.isRootTab ? ' · raiz' : ''}${ago ? ` · ${ago}` : ''}`,
    ...(memory ? [`${formatMemory(memory.all)} · ${memoryHint(memory)}`] : [])
  ].join('\n');
}
