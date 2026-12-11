import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REPOSITORY_SETTINGS, type RepositorySettings } from '@bento/core-domain';
import { ProjectRepositoryList, type ProjectRepositoryListProps } from './ProjectRepositoryList';

function editorWith(
  settings: Record<string, RepositorySettings>,
  openPath: string | null = null
): ProjectRepositoryListProps['editor'] {
  return {
    settingsOf: (relativePath) => settings[relativePath] ?? DEFAULT_REPOSITORY_SETTINGS,
    openPath,
    branches: {
      branches: [{ name: 'develop', isCurrent: true, isRemoteOnly: false }],
      selected: [],
      missing: []
    },
    toggleEnabled: () => undefined,
    toggleOpen: () => undefined,
    toggleBranch: () => undefined
  };
}

describe('ProjectRepositoryList', () => {
  it('mostra nome, caminho e branch atual; HEAD destacado vira "Sem branch"', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList
        truncated={false}
        editor={editorWith({})}
        repositories={[
          { relativePath: 'poc-sdd-backend', name: 'poc-sdd-backend', currentBranch: 'develop' },
          { relativePath: 'projetos/mobile', name: 'mobile', currentBranch: null }
        ]}
      />
    );
    expect(html).toContain('poc-sdd-backend');
    expect(html).toContain('develop');
    expect(html).toContain('projetos/mobile');
    expect(html).toContain('Sem branch');
    expect(html).not.toContain('limite de pastas');
  });

  it('não repete o caminho quando ele é igual ao nome', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList
        truncated={false}
        editor={editorWith({})}
        repositories={[{ relativePath: 'handoffs', name: 'handoffs', currentBranch: 'master' }]}
      />
    );
    expect(html.split('>handoffs<').length - 1).toBe(1);
  });

  it('chave ligada por padrão; desligado não abre as branches; contagem das marcadas', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList
        truncated={false}
        editor={editorWith(
          {
            backend: { enabled: true, mainBranches: ['develop', 'homolog'] },
            handoffs: { enabled: false, mainBranches: [] }
          },
          'handoffs'
        )}
        repositories={[
          { relativePath: 'backend', name: 'backend', currentBranch: 'develop' },
          { relativePath: 'frontend', name: 'frontend', currentBranch: 'main' },
          { relativePath: 'handoffs', name: 'handoffs', currentBranch: 'master' }
        ]}
      />
    );
    expect(html.match(/aria-checked="true"/g)).toHaveLength(2);
    expect(html.match(/aria-checked="false"/g)).toHaveLength(1);
    expect(html).toContain('2 branches');
    expect(html).toContain('Branch atual');
    expect(html).not.toContain('main-branches-list');
  });

  it('abre a lista de branches do filho escolhido', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList
        truncated={false}
        editor={editorWith({}, 'backend')}
        repositories={[{ relativePath: 'backend', name: 'backend', currentBranch: 'develop' }]}
      />
    );
    expect(html).toContain('main-branches-list');
    expect(html).toContain('main-branch-option-develop');
  });

  it('avisa quando a busca parou no limite', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList truncated editor={editorWith({})} repositories={[]} />
    );
    expect(html).toContain('limite de pastas');
  });
});
