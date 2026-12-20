import { describe, expect, it } from 'vitest';
import { IMAGE_MAX_BYTES, IMAGE_OPEN_PRIORITY, imageProblemMessage, isImagePath, isSvgPath } from './imageSource.js';
import { fitScale, stepZoom, zoomLabel } from './imageZoom.js';

describe('visualizador de imagem: regras', () => {
  it('png, jpg, jpeg, gif, webp e svg locais (qualquer caixa) vão para o visualizador', () => {
    for (const ext of ['.png', '.jpg', '.JPEG', '.gif', '.webp', '.svg']) {
      expect(isImagePath('file', ext)).toBe(true);
    }
    expect(isImagePath('file', '.ts')).toBe(false);
    expect(isImagePath('file', '.pdf')).toBe(false);
    expect(isImagePath('http', '.png')).toBe(false);
  });

  it('só o SVG tem o ícone de ver o código', () => {
    expect(isSvgPath('.SVG')).toBe(true);
    expect(isSvgPath('.png')).toBe(false);
  });

  it('prioridade acima do editor de texto (100) e do preview de Markdown (200)', () => {
    expect(IMAGE_OPEN_PRIORITY).toBeGreaterThan(200);
  });

  it('erro claro por tipo de problema, com o limite de tamanho', () => {
    expect(imageProblemMessage('missing', 'a.png')).toBe('Arquivo não encontrado: a.png.');
    expect(imageProblemMessage('too-big', 'a.png')).toContain(`${IMAGE_MAX_BYTES / 1024 / 1024} MB`);
    expect(imageProblemMessage('corrupt', 'a.png')).toContain('corrompido');
  });
});

describe('visualizador de imagem: zoom', () => {
  it('ajustar à tela reduz a imagem grande e não estica a pequena', () => {
    expect(fitScale({ width: 4000, height: 1000 }, { width: 1000, height: 800 })).toBe(0.25);
    expect(fitScale({ width: 100, height: 50 }, { width: 1000, height: 800 })).toBe(1);
  });

  it('medida zerada (imagem ainda carregando, aba escondida) fica em 100%', () => {
    expect(fitScale({ width: 0, height: 0 }, { width: 1000, height: 800 })).toBe(1);
    expect(fitScale({ width: 100, height: 100 }, { width: 0, height: 0 })).toBe(1);
  });

  it('zoom anda pelos passos, a partir de uma escala entre passos, e para nas pontas', () => {
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.3, 1)).toBe(0.5);
    expect(stepZoom(0.3, -1)).toBe(0.25);
    expect(stepZoom(8, 1)).toBe(8);
    expect(stepZoom(0.1, -1)).toBe(0.1);
  });

  it('rótulo em porcentagem inteira', () => {
    expect(zoomLabel(0.333)).toBe('33%');
  });
});
