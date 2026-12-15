import { describe, expect, it } from 'vitest';
import { BENTO_EDITOR_BACKGROUND, DRACULA_THEME } from './draculaTheme.js';

const scopes = DRACULA_THEME.tokenColors.flatMap((color) => color.scope.split(',').map((scope) => scope.trim()));

describe('tema Dracula do editor', () => {
  it('fundo do editor é o fundo do app', () => {
    expect(BENTO_EDITOR_BACKGROUND).toBe('#181a1f');
    expect(DRACULA_THEME.colors['editor.background']).toBe(BENTO_EDITOR_BACKGROUND);
  });

  it('cobre o template do Vue e o JSX (tag, atributo, interpolação), além do script e do style', () => {
    for (const scope of [
      'entity.name.tag',
      'support.class.component',
      'entity.other.attribute-name',
      'punctuation.definition.tag',
      'punctuation.definition.interpolation',
      'punctuation.section.embedded',
      'keyword',
      'storage.type',
      'string',
      'comment',
      'support.type.property-name',
      'constant.numeric'
    ]) {
      expect(scopes).toContain(scope);
    }
  });

  it('continua colorindo os tokens Monarch do Bento (JSON, Markdown, YAML, shell, Python)', () => {
    for (const token of ['number', 'type', 'type.identifier', 'key', 'annotation', 'operator', 'identifier']) {
      expect(scopes).toContain(token);
    }
  });

  it('nenhum escopo repetido (a última regra venceria em silêncio)', () => {
    expect(new Set(scopes).size).toBe(scopes.length);
  });
});
