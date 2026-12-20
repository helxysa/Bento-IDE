import { describe, expect, it } from 'vitest';
import { type FlowDiagram } from './FlowBoardLayout';
import { buildFlowPatch, checkedLinks, wrapText } from './FlowBoardScene';

function ids() {
  let next = 0;
  return () => `id${++next}`;
}

const diagram: FlowDiagram = {
  title: 'Cadastro',
  steps: [
    { id: 'login', label: 'Login', description: 'Entra com e-mail e senha' },
    { id: 'painel', label: 'Painel' },
    { id: 'perfil', label: 'Perfil' }
  ],
  links: []
};

const byType = (elements: ReadonlyArray<Readonly<Record<string, unknown>>>, type: string) => elements.filter((item) => item['type'] === type);

describe('fluxo no Quadro', () => {
  it('sem ligações, liga os passos na ordem', () => {
    expect(checkedLinks(diagram)).toEqual([
      { from: 'login', to: 'painel' },
      { from: 'painel', to: 'perfil' }
    ]);
  });

  it('recusa id repetido e ligação para passo que não existe', () => {
    expect(() => checkedLinks({ ...diagram, steps: [...diagram.steps, { id: 'login', label: 'x' }] })).toThrow('id diferente');
    expect(() => checkedLinks({ ...diagram, links: [{ from: 'login', to: 'nada' }] })).toThrow('não existe');
  });

  it('título, uma caixa com texto por passo e setas ligadas às caixas', () => {
    const patch = buildFlowPatch(diagram, { existing: [], newId: ids(), now: 1 });
    const rects = byType(patch.elements, 'rectangle');
    const arrows = byType(patch.elements, 'arrow');
    expect(rects).toHaveLength(3);
    expect(arrows).toHaveLength(2);
    expect(byType(patch.elements, 'text').map((item) => item['text'])).toEqual(['Cadastro', 'Login\nEntra com e-mail e senha', 'Painel', 'Perfil']);
    const first = arrows[0] as Record<string, { elementId: string }>;
    expect(first['startBinding']?.elementId).toBe(rects[0]?.['id']);
    expect(first['endBinding']?.elementId).toBe(rects[1]?.['id']);
    const boundToFirst = rects[0]?.['boundElements'] as Array<{ type: string; id: string }>;
    expect(boundToFirst.map((item) => item.type)).toEqual(['text', 'arrow']);
    expect(new Set(patch.elements.map((item) => item['id'])).size).toBe(patch.elements.length);
  });

  it('entra abaixo do que já está no quadro, sem mexer nos existentes', () => {
    const existing = [{ id: 'velho', type: 'rectangle', x: 50, y: 100, width: 10, height: 400, isDeleted: false }];
    const patch = buildFlowPatch(diagram, { existing, newId: ids(), now: 1 });
    const tops = patch.elements.map((item) => Number(item['y']));
    expect(Math.min(...tops)).toBeGreaterThan(500);
    expect(patch.elements.every((item) => item['id'] !== 'velho')).toBe(true);
  });

  it('passo com print: imagem em cima da caixa, no mesmo grupo, e o arquivo vai junto', () => {
    const image = { dataUrl: 'data:image/png;base64,AAAA', mimeType: 'image/png' as const, width: 1280, height: 720 };
    const patch = buildFlowPatch({ ...diagram, steps: [{ id: 'a', label: 'A', image }, { id: 'b', label: 'B' }] }, { existing: [], newId: ids(), now: 1 });
    const [picture] = byType(patch.elements, 'image');
    const [box] = byType(patch.elements, 'rectangle');
    expect(Number(picture?.['y']) + Number(picture?.['height'])).toBeLessThan(Number(box?.['y']));
    expect(picture?.['groupIds']).toEqual(box?.['groupIds']);
    expect(Object.values(patch.files)).toHaveLength(1);
    expect(patch.files[String(picture?.['fileId'])]?.['dataURL']).toBe(image.dataUrl);
  });

  it('quebra texto longo sem cortar palavra', () => {
    expect(wrapText('um texto bem comprido para caber em uma caixa', 16).split('\n').every((line) => line.length <= 16)).toBe(true);
  });
});
