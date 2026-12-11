import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProjectRepositoryList } from './ProjectRepositoryList';

describe('ProjectRepositoryList', () => {
  it('mostra nome, caminho e branch atual; HEAD destacado vira "Sem branch"', () => {
    const html = renderToStaticMarkup(
      <ProjectRepositoryList
        truncated={false}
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
        repositories={[{ relativePath: 'handoffs', name: 'handoffs', currentBranch: 'master' }]}
      />
    );
    expect(html.split('>handoffs<').length - 1).toBe(1);
  });

  it('avisa quando a busca parou no limite', () => {
    const html = renderToStaticMarkup(<ProjectRepositoryList truncated repositories={[]} />);
    expect(html).toContain('limite de pastas');
  });
});
