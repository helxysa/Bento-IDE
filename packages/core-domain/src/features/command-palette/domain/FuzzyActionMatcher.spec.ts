import { describe, expect, it } from 'vitest';
import { FuzzyActionMatcher } from './FuzzyActionMatcher';
import { type PaletteAction } from './PaletteAction';

const SAMPLE_ACTIONS: ReadonlyArray<PaletteAction> = [
  {
    id: 'open-claude-accounts',
    title: 'Contas Claude Code',
    subtitle: 'Gerenciar perfis OAuth (CLAUDE_CONFIG_DIR) e API Tokens',
    category: 'Contas',
    keywords: ['claude', 'conta', 'contas', 'oauth', 'token', 'api', 'keyring', 'config'],
    shortcut: 'Ctrl+,'
  },
  {
    id: 'new-workspace',
    title: 'Nova Workspace',
    subtitle: 'Criar uma nova workspace informando apenas o nome',
    category: 'Workspaces',
    keywords: ['workspace', 'criar', 'nova', 'pasta']
  },
  {
    id: 'project-falcon',
    title: 'Projeto Falcon API',
    subtitle: '/home/dev/falcon-api',
    category: 'Projetos',
    keywords: ['falcon', 'projeto', 'abrir', 'ide']
  }
];

describe('FuzzyActionMatcher (Domínio OOP)', () => {
  const matcher = new FuzzyActionMatcher();

  it('ranqueia Contas Claude no topo ao buscar por "claude", "conta" ou "oauth"', () => {
    for (const query of ['claude', 'conta', 'contas', 'oauth', 'configuração claude']) {
      const results = matcher.match(SAMPLE_ACTIONS, query);
      expect(results.length).toBeGreaterThan(0);
      expect(results[0]?.action.id).toBe('open-claude-accounts');
    }
  });

  it('suporta busca fuzzy e ignora acentos e maiúsculas', () => {
    const fuzzy = matcher.match(SAMPLE_ACTIONS, 'flcn');
    expect(fuzzy[0]?.action.id).toBe('project-falcon');

    const empty = matcher.match(SAMPLE_ACTIONS, '   ');
    expect(empty).toHaveLength(SAMPLE_ACTIONS.length);

    const noMatch = matcher.match(SAMPLE_ACTIONS, 'zzzzzzzz');
    expect(noMatch).toEqual([]);
  });
});
