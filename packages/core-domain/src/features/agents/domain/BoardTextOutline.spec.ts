import { describe, expect, it } from 'vitest';
import { parseBoardText } from './BoardTextOutline';
import { buildFlowPatch } from './FlowBoardScene';

describe('parseBoardText', () => {
  it('lista com recuo: título do #, passos em ordem e filho saindo do pai', () => {
    const diagram = parseBoardText('# Checkout\n1. Carrinho\n2. Pagamento: cartão ou pix\n  - Pix\n  - Cartão\n3. Recibo', undefined, 'flow');
    expect(diagram.title).toBe('Checkout');
    expect(diagram.steps.map((step) => step.label)).toEqual(['Carrinho', 'Pagamento', 'Pix', 'Cartão', 'Recibo']);
    expect(diagram.steps[1]?.description).toBe('cartão ou pix');
    expect(diagram.links).toEqual([
      { from: 'p1', to: 'p2' },
      { from: 'p2', to: 'p3' },
      { from: 'p2', to: 'p4' },
      { from: 'p2', to: 'p5' }
    ]);
  });

  it('setas com rótulo reaproveitam o mesmo item pelo nome', () => {
    const diagram = parseBoardText('Login -> Painel\nLogin -[erro]-> Tela de erro', 'Acesso');
    expect(diagram.title).toBe('Acesso');
    expect(diagram.steps.map((step) => step.label)).toEqual(['Login', 'Painel', 'Tela de erro']);
    expect(diagram.links).toEqual([{ from: 'p1', to: 'p2' }, { from: 'p1', to: 'p3', label: 'erro' }]);
  });

  it('um parágrafo vira uma nota inteira, num cartão que cresce', () => {
    const thought = 'Talvez a gente devesse guardar as abas por projeto para não piscar a tela ao trocar de workspace e também não perder o foco do editor';
    const diagram = parseBoardText(thought, undefined, 'note');
    expect(diagram.steps).toEqual([{ id: 'p1', label: thought, card: true }]);
    expect(diagram.connect).toBe(false);
    const ids = Array.from({ length: 20 }, (_, at) => `id${at}`);
    const patch = buildFlowPatch(diagram, { existing: [], newId: () => ids.shift() ?? 'x', now: 1 });
    const box = patch.elements.find((element) => element['type'] === 'rectangle');
    expect(Number(box?.['height'])).toBeGreaterThan(76);
  });

  it('texto vazio é recusado', () => {
    expect(() => parseBoardText('  \n ')).toThrow();
  });
});
