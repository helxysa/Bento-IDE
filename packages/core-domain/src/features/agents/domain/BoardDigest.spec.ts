import { describe, expect, it } from 'vitest';
import { digestBoard } from './BoardDigest';

const BOARD = [
  { id: 'b', type: 'rectangle', x: 300, y: 0 },
  { id: 'bt', type: 'text', containerId: 'b', text: 'Revisão\ndo PR', originalText: 'Revisão\ndo PR', x: 0, y: 0 },
  { id: 'a', type: 'rectangle', x: 0, y: 0 },
  { id: 'at', type: 'text', containerId: 'a', text: 'Escrever testes', x: 0, y: 0 },
  { id: 'n', type: 'text', text: 'Nota solta', x: 0, y: 500 },
  { id: 'gone', type: 'text', text: 'Apagado', x: 0, y: 600, isDeleted: true },
  { id: 'r', type: 'arrow', startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' } },
  { id: 'rt', type: 'text', containerId: 'r', text: 'depois' },
  { id: 'loose', type: 'arrow', startBinding: { elementId: 'a' }, endBinding: null },
  { id: 'img', type: 'image', x: 0, y: 900 }
];

describe('quadro resumido', () => {
  it('só texto, em ordem de leitura, com as ligações e sem apagados', () => {
    expect(digestBoard(BOARD)).toEqual({
      summary: '3 itens, 1 ligações, 1 imagens.',
      items: ['Escrever testes', 'Revisão / do PR', 'Nota solta'],
      links: ['Escrever testes -[depois]-> Revisão / do PR'],
      truncated: false
    });
  });

  it('checklist longo volta inteiro; só o exagero é cortado, e o corte aparece', () => {
    const read = (text: string) => digestBoard([{ id: 'n', type: 'text', text, x: 0, y: 0 }]).items[0] ?? '';
    expect(read('a'.repeat(900))).toHaveLength(900);
    expect(read('a'.repeat(2000))).toMatch(/^a{1499}…$/);
  });

  it('filtra pelo texto sem acento nem maiúscula e mantém só as ligações dos itens achados', () => {
    const digest = digestBoard(BOARD, ' revisao ');
    expect(digest.items).toEqual(['Revisão / do PR']);
    expect(digest.links).toHaveLength(1);
    expect(digest.summary).toContain('com "revisao"');
    expect(digestBoard(BOARD, 'nada disso').items).toEqual([]);
  });
});
