import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { wheelScroll } from './TabStrip';
import { RoundedTmuxTabBar } from './RoundedTmuxTabBar';

const noop = () => undefined;
const render = (openError: string | null) => renderToStaticMarkup(
  <RoundedTmuxTabBar tabs={[]} activeTab={null} onSelectTab={noop} onCloseTab={noop} onRenameTab={noop} openError={openError} onClearOpenError={noop}
    onRenameTask={async () => null} onOpenNewTab={noop} newTabSource={{ workspaceId: 'w', project: { id: 'p', mainBranches: [], repositorySettings: {} } } as never} />
);

describe('RoundedTmuxTabBar (aba que não abriu)', () => {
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

describe('barra de abas sem rolagem por cima', () => {
  const html = render(null);

  it('a faixa rola sem mostrar a barra, e o "+" fica fora dela', () => {
    const strip = html.match(/<div[^>]*data-testid="tab-strip"[^>]*><\/div>/)?.[0] ?? '';
    expect(strip).toContain('overflow-x-auto');
    expect(strip).toContain('[scrollbar-width:none]');
    expect(html.indexOf('data-testid="new-task-tab-button"')).toBeGreaterThan(html.indexOf(strip) + strip.length - 1);
  });

  it('roda vertical do mouse vira rolagem horizontal; gesto horizontal fica com o navegador', () => {
    expect(wheelScroll(0, 100)).toBe(100);
    expect(wheelScroll(0, -100)).toBe(-100);
    expect(wheelScroll(40, 5)).toBe(0);
  });
});
