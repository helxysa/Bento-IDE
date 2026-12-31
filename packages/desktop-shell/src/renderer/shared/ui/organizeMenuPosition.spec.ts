import { describe, expect, it } from 'vitest';
import { organizeMenuPosition } from './organizeMenuPosition';

const window900 = { width: 900, height: 600 };

describe('menu "Ordem e cor"', () => {
  it('abre abaixo do botão, alinhado pela direita', () => {
    expect(organizeMenuPosition({ left: 400, right: 424, top: 100, bottom: 132 }, window900)).toEqual({ left: 248, top: 136 });
  });

  it('na lateral não sai pela esquerda: alinha à esquerda do botão', () => {
    expect(organizeMenuPosition({ left: 130, right: 154, top: 100, bottom: 132 }, window900)).toEqual({ left: 130, top: 136 });
  });

  it('na última linha sobe para dentro da janela', () => {
    expect(organizeMenuPosition({ left: 130, right: 154, top: 560, bottom: 592 }, window900)).toEqual({ left: 130, top: 420 });
  });
});
