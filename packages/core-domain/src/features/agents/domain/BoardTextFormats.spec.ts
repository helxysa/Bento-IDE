import { describe, expect, it } from 'vitest';
import { parseBoardText } from './BoardTextOutline';
import { buildFlowPatch } from './FlowBoardScene';

function patchOf(text: string, format?: Parameters<typeof parseBoardText>[2]) {
  const ids = Array.from({ length: 200 }, (_, at) => `id${at}`);
  return buildFlowPatch(parseBoardText(text, undefined, format), { existing: [], newId: () => ids.shift() ?? 'x', now: 1 });
}

const count = (patch: ReturnType<typeof patchOf>, type: string) => patch.elements.filter((element) => element['type'] === type).length;

describe('formatos do Quadro: só fluxo tem setas', () => {
  it('checklist é texto solto, ☑ feito e ☐ a fazer, sem caixa nem setas', () => {
    const diagram = parseBoardText('# Fechando hoje\n- [x] Revisar MR\n- [ ] Subir release\n  - [ ] Avisar o time\n- Testar no app');
    expect(diagram.title).toBe('Fechando hoje');
    expect(diagram.connect).toBe(false);
    expect(diagram.steps).toHaveLength(1);
    expect(diagram.steps[0]?.label).toBe('☑ Revisar MR\n☐ Subir release\n   ☐ Avisar o time\n☐ Testar no app');
    const patch = patchOf('- [x] a\n- [ ] b');
    expect(count(patch, 'arrow')).toBe(0);
    expect(count(patch, 'rectangle')).toBe(0);
    expect(patch.elements).toHaveLength(1);
    expect(patch.elements[0]).toMatchObject({ type: 'text', containerId: null, textAlign: 'left', text: '☑ a\n☐ b' });
  });

  it('lista sem pedir fluxo vira um cartão com marcadores e números, sem setas', () => {
    const diagram = parseBoardText('1. Banco\n2. API\n  - rota nova\n- Front', undefined, 'list');
    expect(diagram.steps.map((step) => step.label)).toEqual(['1. Banco\n2. API\n   • rota nova\n• Front']);
    expect(count(patchOf('- a\n- b\n- c'), 'arrow')).toBe(0);
  });

  it('a mesma lista com format flow continua virando caixas ligadas', () => {
    const patch = patchOf('- a\n- b\n- c', 'flow');
    expect(count(patch, 'rectangle')).toBe(3);
    expect(count(patch, 'arrow')).toBe(2);
  });

  it('setas no texto escolhem fluxo sozinhas', () => {
    expect(count(patchOf('Login -> Painel -> Sair'), 'arrow')).toBe(2);
  });

  it('parágrafos viram post-its separados; subitem fica no post-it de cima', () => {
    const diagram = parseBoardText('Ideia de cache das abas\nPerguntar sobre o banco compartilhado\n  - ver volumes', undefined, 'notes');
    expect(diagram.steps.map((step) => step.label)).toEqual(['Ideia de cache das abas', 'Perguntar sobre o banco compartilhado\n   • ver volumes']);
    expect(count(patchOf('a\nb\nc'), 'arrow')).toBe(0);
    expect(count(patchOf('a\nb\nc', 'notes'), 'rectangle')).toBe(3);
  });

  it('lembrete sem format fica escrito como texto, com título só se vier, e o recuo se mantém', () => {
    const patch = patchOf('Pedir a conferência\n  - das cinco perguntas');
    expect(patch.elements.map((element) => element['text'])).toEqual(['Pedir a conferência\n   • das cinco perguntas']);
    expect(patchOf('# Lembrete\nPedir a conferência').elements.map((element) => element['text'])).toEqual(['Lembrete', 'Pedir a conferência']);
  });

  it('checklist pedido explicitamente transforma itens comuns em caixinhas', () => {
    expect(parseBoardText('Revisar\nTestar', 'Hoje', 'checklist').steps[0]?.label).toBe('Revisar\nTestar');
    expect(parseBoardText('- Revisar\n- Testar', 'Hoje', 'checklist').steps[0]?.label).toBe('☐ Revisar\n☐ Testar');
  });
});
