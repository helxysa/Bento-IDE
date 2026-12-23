import { describe, expect, it } from 'vitest';
import { type AgentProbe } from './AgentStatus';
import { claudeSessionsToHibernate, type IdleCandidate } from './IdleClaudePolicy';

const now = 1_000_000;
const threeHoursAgo = now - 3 * 60 * 60;
const idle: AgentProbe = { sessionExists: true, claudeRunning: true, paneTitle: '✳ Revisar PR', lastActivityEpochSec: threeHoursAgo };

function candidate(name: string, patch: Partial<IdleCandidate> & { probe?: Partial<AgentProbe> } = {}): IdleCandidate {
  return { tabSessionName: name, tabStatus: patch.tabStatus ?? 'hibernated', probe: { ...idle, ...patch.probe } };
}

describe('claudeSessionsToHibernate', () => {
  it('encerra só o Claude parado há 30 min ou mais de aba hibernada', () => {
    const result = claudeSessionsToHibernate(
      [
        candidate('bento_parada'),
        candidate('bento_ativa', { tabStatus: 'active' }),
        candidate('bento_fundo', { tabStatus: 'background' }),
        candidate('bento_trabalhando', { probe: { paneTitle: '⠋ Rodando testes' } }),
        candidate('bento_recente', { probe: { lastActivityEpochSec: now - 29 * 60 } }),
        candidate('bento_sem_claude', { probe: { claudeRunning: false } }),
        candidate('bento_desconhecida', { probe: { lastActivityEpochSec: 0 } })
      ],
      now
    );
    expect(result).toEqual(['bento_parada']);
  });

  it('exatamente no limite já conta como parado', () => {
    expect(claudeSessionsToHibernate([candidate('bento_x', { probe: { lastActivityEpochSec: now - 30 * 60 } })], now)).toEqual(['bento_x']);
  });
});
