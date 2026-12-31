import { type AgentNodeDto, type TabMemoryDto } from '@bento/core-domain';
import { agoLabel } from './agentTime';
import { formatMemory, memoryHint } from './memoryLabel';

/** Dica da linha: conversa, branch, pasta (com 2+), última atividade e memória (R62, R70). */
export function tabRowHint(agent: AgentNodeDto, memory: TabMemoryDto | undefined, folder?: string, now = Date.now()): string {
  const ago = agoLabel(agent.lastActivityAt, now);
  const name = agent.tag ? `[${agent.tag}] ${agent.title}` : agent.title;
  return [
    agent.conversation ? `${name} — conversa: ${agent.conversation}` : name,
    `aba ${agent.tabIndex}${agent.branchName ? ` · ${agent.branchName}` : agent.isRootTab ? ' · raiz' : ''}${folder ? ` · pasta ${folder}` : ''}${ago ? ` · ${ago}` : ''}${agent.status === 'active' ? ' · Claude rodando' : ''}`,
    ...(memory ? [`${formatMemory(memory.all)} · ${memoryHint(memory)}`] : [])
  ].join('\n');
}
