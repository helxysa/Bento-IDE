import { type AgentProbe } from './AgentStatus';

export interface AgentSessionProbe {
  /**
   * Uma sondagem para todas as abas. A chave é o `tmuxSessionName` da aba; abas sem sessão do
   * Claude ficam fora do mapa.
   */
  probeAll(tmuxSessionNames: ReadonlyArray<string>): Promise<ReadonlyMap<string, AgentProbe>>;
}
