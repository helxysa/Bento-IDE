import { describe, expect, it } from 'vitest';
import { buildIdeGuidance } from './IdeGuidance';
import { competingBrowserArgs, DEFAULT_TOOLS_SETTINGS } from './ToolsSettings';

describe('competingBrowserArgs', () => {
  it('bloqueio ligado: nega os servidores inteiros e desliga o Claude in Chrome', () => {
    expect(competingBrowserArgs(DEFAULT_TOOLS_SETTINGS)).toEqual([
      '--disallowedTools',
      'mcp__playwright',
      'mcp__claude-in-chrome',
      '--no-chrome'
    ]);
  });

  it('bloqueio desligado: nenhum argumento', () => {
    expect(competingBrowserArgs({ ...DEFAULT_TOOLS_SETTINGS, blockCompetingBrowsers: false })).toEqual([]);
  });

  it('nunca nega o próprio bento-browser', () => {
    expect(competingBrowserArgs(DEFAULT_TOOLS_SETTINGS).some((arg) => arg.includes('bento'))).toBe(false);
  });
});

describe('buildIdeGuidance', () => {
  it('com o navegador: orienta bento-ide, eficiência, bento-browser e as ferramentas compostas', () => {
    const text = buildIdeGuidance(DEFAULT_TOOLS_SETTINGS);
    expect(text).toContain('bento-ide');
    expect(text).toContain('de uma vez');
    expect(text).not.toContain('curl');
    expect(text).toContain('bento-browser');
    expect(text).toContain('open_local_app');
    expect(text).toContain('finish_recording');
    expect(text).toContain('get_workspace_context');
    expect(text).toContain('run_saved_flow');
    expect(text).toContain('browser_find');
    expect(text).not.toContain('não devolvem a página');
    expect(buildIdeGuidance({ ...DEFAULT_TOOLS_SETTINGS, browserLean: true })).toContain('não devolvem a página');
    expect(text).toContain('browser_start_video');
    expect(text).toContain('draw_flow_on_board');
    expect(text).toContain('write_on_board');
  });

  it('sem o navegador: não menciona bento-browser', () => {
    const text = buildIdeGuidance({ ...DEFAULT_TOOLS_SETTINGS, browserEnabled: false });
    expect(text).toContain('bento-ide');
    expect(text).not.toContain('bento-browser');
  });

  it('sempre orienta consultar list_environment_resources e reaproveitar containers, sem proibir criar', () => {
    for (const browserEnabled of [true, false]) {
      const text = buildIdeGuidance({ ...DEFAULT_TOOLS_SETTINGS, browserEnabled });
      expect(text).toContain('list_environment_resources');
      expect(text).toContain('crie novos quando necessário');
    }
  });
});
