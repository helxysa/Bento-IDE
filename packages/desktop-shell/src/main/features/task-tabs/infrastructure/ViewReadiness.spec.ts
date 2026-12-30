import { describe, expect, it } from 'vitest';
import { ViewReadiness } from './ViewReadiness';

function setup() {
  let now = 1000;
  const logged: string[] = [];
  const readiness = new ViewReadiness((event, ms) => logged.push(`${event} ${ms}`), () => now);
  return { readiness, logged, pass: (ms: number) => (now += ms) };
}

describe('ViewReadiness: do clique até a view ficar pronta', () => {
  it('view fria: mede do clique, cada etapa uma vez só', () => {
    const { readiness, logged, pass } = setup();
    readiness.mounted('a');
    readiness.activated('a', 'cold', 1000);
    pass(500);
    readiness.report('a', 'ide');
    readiness.report('a', 'ide');
    pass(200);
    readiness.report('a', 'cli');
    expect(logged).toEqual(['view.ide_ready.cold 500', 'view.cli_ready.cold 700']);
  });

  it('pré-carregada que já avisou antes do clique conta 0; a que avisa depois, o que faltou', () => {
    const { readiness, logged, pass } = setup();
    readiness.mounted('a');
    readiness.report('a', 'ide');
    pass(3000);
    readiness.activated('a', 'preloaded', 4000);
    pass(80);
    readiness.report('a', 'cli');
    expect(logged).toEqual(['view.ide_ready.preloaded 0', 'view.cli_ready.preloaded 80']);
  });

  it('aba quente não mede; aviso sem clique é ignorado', () => {
    const { readiness, logged } = setup();
    readiness.mounted('a');
    readiness.activated('a', 'warm', 1000);
    readiness.report('a', 'ide');
    readiness.report('desconhecida', 'ide');
    expect(logged).toEqual([]);
  });

  it('sair da aba antes de ficar pronta descarta o clique: o tempo fora não entra na conta', () => {
    const { readiness, logged, pass } = setup();
    readiness.mounted('a');
    readiness.mounted('b');
    readiness.activated('a', 'cold', 1000);
    readiness.activated('b', 'warm', 1100);
    pass(60_000);
    readiness.report('a', 'ide');
    readiness.activated('a', 'warm', 61_000);
    expect(logged).toEqual([]);
  });

  it('CLI ligado muito depois do clique não vira medida de abertura', () => {
    const { readiness, logged, pass } = setup();
    readiness.mounted('a');
    readiness.activated('a', 'cold', 1000);
    pass(600_000);
    readiness.report('a', 'cli');
    expect(logged).toEqual([]);
  });

  it('view recriada começa do zero', () => {
    const { readiness, logged } = setup();
    readiness.mounted('a');
    readiness.report('a', 'ide');
    readiness.forget('a');
    readiness.mounted('a');
    readiness.activated('a', 'preloaded', 1000);
    expect(logged).toEqual([]);
  });
});
