import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NewEnvironmentPanel } from './NewEnvironmentPanel';

describe('NewEnvironmentPanel', () => {
  it('lista os filhos sem nenhum marcado; origem é a primeira permitida ou a branch atual', () => {
    const html = renderToStaticMarkup(
      <NewEnvironmentPanel
        onCreate={() => undefined}
        repositories={[
          { relativePath: 'backend', name: 'backend', currentBranch: 'feature/x', mainBranches: ['develop', 'main'] },
          { relativePath: 'projetos/frontend', name: 'frontend', currentBranch: 'main', mainBranches: [] }
        ]}
      />
    );
    expect(html).not.toContain('checked=""');
    expect(html).toContain('<option value="develop" selected="">develop</option>');
    expect(html).toContain('projetos/frontend');
    expect(html).toContain('title="Branch atual">main<');
    expect(html).toContain('Abrir com 0 repositórios');
    expect(html).toMatch(/disabled=""[^>]*data-testid="new-env-create"|data-testid="new-env-create"[^>]*disabled=""/);
  });
});
