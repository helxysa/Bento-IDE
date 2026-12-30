import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type ClaudeToolsDto } from '@bento/core-domain';
import { ClaudeToolsPanel } from './ClaudeToolsPanel';

const noop = () => undefined;
const TOOLS: ClaudeToolsDto = {
  items: [
    { kind: 'plugin', name: 'superpowers@m', enabled: true },
    { kind: 'mcp', name: 'gitlab', enabled: false }
  ],
  warnings: [],
  claudeOutdated: false
};

const panel = (tools: ClaudeToolsDto, reopen: (() => void) | null = null): string =>
  renderToStaticMarkup(<ClaudeToolsPanel tools={tools} error={null} onToggle={noop} onClose={noop} onReopenClaude={reopen} />);

describe('painel "Extensões"', () => {
  it('agrupa o que há, com ligar e desligar; grupo vazio não aparece', () => {
    const html = panel(TOOLS);
    expect(html).toContain('superpowers@m');
    expect(html).toContain('Desligar');
    expect(html).toContain('Ligar');
    expect(html).not.toContain('>Skills<');
    expect(html).not.toContain('claude-tools-outdated');
  });

  it('avisa o Claude atrasado, com "Reabrir agora" só com ele aberto, e mostra falhas', () => {
    const late = { ...TOOLS, claudeOutdated: true, warnings: ['Não foi possível ligar a skill "x".'] };
    expect(panel(late, noop)).toContain('Reabrir agora');
    expect(panel(late)).not.toContain('Reabrir agora');
    expect(panel(late)).toContain('Não foi possível ligar');
    expect(panel({ ...TOOLS, items: [] })).toContain('Nada instalado');
  });
});
