/** `active` = há um Claude CLI rodando na sessão da aba; `inactive` = não há. */
export type AgentStatus = 'active' | 'inactive';

export interface AgentProbe {
  readonly sessionExists: boolean;
  readonly claudeRunning: boolean;
  readonly paneTitle: string;
  /** Epoch em segundos da última atividade da sessão; 0 = desconhecida. */
  readonly lastActivityEpochSec: number;
}

/** Só metadados do tmux e a árvore de processos (nunca a saída do terminal). */
export function deriveAgentStatus(probe: AgentProbe): AgentStatus {
  return probe.sessionExists && probe.claudeRunning ? 'active' : 'inactive';
}

/** Título da conversa, sem o glyph de estado que o Claude coloca na frente. */
export function parseAgentTitle(paneTitle: string): string | null {
  const title = paneTitle.replace(/^[\u2800-\u28ff✳*·\s]+/u, '').trim();
  return title.length > 0 && title !== 'Claude Code' ? title : null;
}
