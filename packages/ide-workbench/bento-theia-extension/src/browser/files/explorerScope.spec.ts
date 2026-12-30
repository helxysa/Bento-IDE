import { describe, expect, it } from 'vitest';
import { isShownInExplorer } from './explorerScope';

const scope = ['api', 'docs/arquitetura'];

describe('isShownInExplorer', () => {
  it('mostra as pastas do escopo, o que há dentro e o caminho até elas', () => {
    for (const folder of ['api', 'api/src', 'docs', 'docs/arquitetura']) {
      expect(isShownInExplorer(folder, true, scope)).toBe(true);
    }
  });

  it('esconde as outras pastas, inclusive com o mesmo começo de nome', () => {
    for (const folder of ['web', 'api-antiga', 'docs/outros']) {
      expect(isShownInExplorer(folder, true, scope)).toBe(false);
    }
  });

  it('arquivos, a raiz e abas sem escopo aparecem', () => {
    expect(isShownInExplorer('CLAUDE.md', false, scope)).toBe(true);
    expect(isShownInExplorer('', true, scope)).toBe(true);
    expect(isShownInExplorer('web', true, null)).toBe(true);
  });
});
