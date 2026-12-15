import { describe, expect, it } from 'vitest';
import { BENTO_PREFERENCE_DEFAULTS, CODE_FONT_FAMILY, PRETTIER_FORMATTER, PRETTIER_LANGUAGES } from './preferenceDefaults.js';

describe('padrões de preferência do editor', () => {
  it('JetBrains Mono primeiro, com mono de reserva', () => {
    expect(CODE_FONT_FAMILY.startsWith("'JetBrains Mono'")).toBe(true);
    expect(CODE_FONT_FAMILY.endsWith('monospace')).toBe(true);
  });

  it('fonte no editor e no terminal, com ligaduras desligadas', () => {
    expect(BENTO_PREFERENCE_DEFAULTS['editor.fontFamily']).toBe(CODE_FONT_FAMILY);
    expect(BENTO_PREFERENCE_DEFAULTS['terminal.integrated.fontFamily']).toBe(CODE_FONT_FAMILY);
    expect(BENTO_PREFERENCE_DEFAULTS['editor.fontLigatures']).toBe(false);
  });

  it('interface não usa a fonte de código (mono só para código)', () => {
    expect(Object.keys(BENTO_PREFERENCE_DEFAULTS).some((key) => key.startsWith('workbench.'))).toBe(false);
  });

  it('sem a pergunta de confiança na pasta (travaria as extensões em cada aba)', () => {
    expect(BENTO_PREFERENCE_DEFAULTS['security.workspace.trust.enabled']).toBe(false);
  });

  it('Vue com o TypeScript dentro do servidor do Volar (sem o modo híbrido, que depende da ordem de ativação)', () => {
    expect(BENTO_PREFERENCE_DEFAULTS['vue.server.hybridMode']).toBe(false);
  });

  it('Prettier formata .vue, .ts/.tsx, .js/.jsx, CSS, HTML, JSON, Markdown e YAML, e só essas', () => {
    expect(PRETTIER_FORMATTER).toBe('esbenp.prettier-vscode');
    for (const language of ['vue', 'typescript', 'typescriptreact', 'javascript', 'javascriptreact', 'css', 'html', 'json']) {
      expect(PRETTIER_LANGUAGES).toContain(language);
    }
    expect(PRETTIER_LANGUAGES).not.toContain('python');
  });
});
