import { describe, expect, it } from 'vitest';
import { isValidOrderKey, withValidOrderKeys } from './sceneOrderKeys';

describe('isValidOrderKey', () => {
  it('aceita as chaves que o Excalidraw gera e recusa fração terminada em 0', () => {
    expect(['a0', 'a1', 'aD', 'a001', 'a009', 'b00', 'Zz'].every(isValidOrderKey)).toBe(true);
    expect(['a010', 'a00', 'b0', '', 'a', '-1', 'a0!'].some(isValidOrderKey)).toBe(false);
  });
});

describe('withValidOrderKeys', () => {
  // Amostra real: quadro escrito à mão que deixava a janela em branco (`invalid order key: a010`).
  const handWritten = JSON.stringify({
    type: 'excalidraw',
    elements: Array.from({ length: 10 }, (_, at) => ({ id: `e${at + 1}`, type: 'text', index: `a${String(at + 1).padStart(3, '0')}` })),
    appState: { viewBackgroundColor: '#ffffff' }
  });

  it('tira todos os índices quando algum é inválido, mantendo a ordem e o resto da cena', () => {
    const fixed = JSON.parse(withValidOrderKeys(handWritten)) as { elements: Array<Record<string, unknown>>; appState: unknown };
    expect(fixed.elements.map((element) => element.id)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10']);
    expect(fixed.elements.some((element) => 'index' in element)).toBe(false);
    expect(fixed.appState).toEqual({ viewBackgroundColor: '#ffffff' });
  });

  it('tira os índices fora de ordem', () => {
    const scene = JSON.stringify({ elements: [{ id: 'x', index: 'a2' }, { id: 'y', index: 'a1' }] });
    expect(withValidOrderKeys(scene)).not.toContain('"index"');
  });

  it('não mexe em cena válida nem em cena sem elementos', () => {
    const valid = JSON.stringify({ elements: [{ id: 'x', index: 'a0' }, { id: 'y', index: 'a1' }] });
    expect(withValidOrderKeys(valid)).toBe(valid);
    expect(withValidOrderKeys('{"appState":{}}')).toBe('{"appState":{}}');
  });
});
