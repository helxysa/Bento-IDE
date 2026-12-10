import { describe, expect, it } from 'vitest';
import { type AgentProbe, deriveAgentStatus, parseAgentTitle } from './AgentStatus';

const base: AgentProbe = {
  sessionExists: true,
  claudeRunning: true,
  paneTitle: '✳ Refatorar login',
  lastActivityEpochSec: 100
};

describe('deriveAgentStatus', () => {
  it('claude rodando na sessão: ativo', () => {
    expect(deriveAgentStatus(base)).toBe('active');
  });
  it('sem sessão ou com o claude encerrado: inativo', () => {
    expect(deriveAgentStatus({ ...base, sessionExists: false })).toBe('inactive');
    expect(deriveAgentStatus({ ...base, claudeRunning: false })).toBe('inactive');
  });
});

describe('parseAgentTitle', () => {
  it('tira o glyph de estado', () => {
    expect(parseAgentTitle('✳ Refatorar login')).toBe('Refatorar login');
    expect(parseAgentTitle('⠐ Criar testes')).toBe('Criar testes');
  });
  it('título genérico ou vazio vira null', () => {
    expect(parseAgentTitle('✳ Claude Code')).toBeNull();
    expect(parseAgentTitle('')).toBeNull();
  });
});
