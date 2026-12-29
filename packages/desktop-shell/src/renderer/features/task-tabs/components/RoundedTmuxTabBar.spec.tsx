import { type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RoundedTmuxTabBar } from './RoundedTmuxTabBar';

describe('RoundedTmuxTabBar (aba que não abriu)', () => {
  const render = (openError: string | null) => {
    const props = {
      tabs: [],
      activeTab: null,
      newTabSource: { workspaceId: 'w1', project: { mainBranches: [] } },
      openError
    } as unknown as ComponentProps<typeof RoundedTmuxTabBar>;
    return renderToStaticMarkup(<RoundedTmuxTabBar {...props} />);
  };

  it('mostra o motivo na barra, que o editor não cobre, e dá para fechar', () => {
    const html = render('O terminal não abriu.');
    expect(html).toContain('role="alert"');
    expect(html).toContain('A aba não abriu: O terminal não abriu.');
    expect(html).toContain('Fechar aviso');
  });

  it('sem falha não mostra aviso', () => {
    expect(render(null)).not.toContain('role="alert"');
  });
});
