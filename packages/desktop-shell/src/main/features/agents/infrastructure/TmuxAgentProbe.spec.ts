import { describe, expect, it } from 'vitest';
import { parentsOfClaude, parsePaneRows } from './TmuxAgentProbe';

describe('parsePaneRows', () => {
  it('lê sessão, pid, atividade e título (inclusive título com tab)', () => {
    const rows = parsePaneRows('s_claude\t100\t1700\t✳ Fazer\tisso\n\nlinha-ruim\n');
    expect(rows).toEqual([{ session: 's_claude', pid: 100, activity: 1700, title: '✳ Fazer\tisso' }]);
  });
});

describe('parentsOfClaude', () => {
  it('devolve só os pais de processos chamados claude', () => {
    const ps = ' 10 1 sh\n 11 10 claude\n 12 10 fish\n 20 1 sh\n 21 20 node\n';
    expect([...parentsOfClaude(ps)]).toEqual([10]);
  });
});
