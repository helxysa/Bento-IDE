import { describe, expect, it } from 'vitest';
import { buildIdeGuidance } from './IdeGuidance';
import { DEFAULT_TOOLS_SETTINGS } from './ToolsSettings';

describe('orientação do Claude do Bento', () => {
  it('com navegador: o planejamento vem como passo inicial dos testes', () => {
    const guidance = buildIdeGuidance({ ...DEFAULT_TOOLS_SETTINGS, browserEnabled: true });

    expect(guidance).toContain('Passo inicial obrigatório, antes de montar cenários de teste');
    expect(guidance).toContain('browser_find');
  });

  it('sem navegador: não fala de testes no bento-browser', () => {
    const guidance = buildIdeGuidance({ ...DEFAULT_TOOLS_SETTINGS, browserEnabled: false });

    expect(guidance).not.toContain('Passo inicial obrigatório');
    expect(guidance).not.toContain('bento-browser');
  });
});
