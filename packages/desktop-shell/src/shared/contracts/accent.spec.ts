import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLORS } from '@bento/core-domain';
import { accentCss } from './accent';

describe('cor do workspace no foco e na aba ativa', () => {
  it('a cor escolhida; sem cor, o violeta', () => {
    expect(accentCss('azul')).toBe('rgba(96,165,250,0.7)');
    expect(accentCss(null)).toBe('rgba(167,139,250,0.7)');
  });

  it('toda cor de workspace tem a sua', () => {
    expect(new Set(WORKSPACE_COLORS.map(accentCss)).size).toBe(WORKSPACE_COLORS.length);
  });
});
