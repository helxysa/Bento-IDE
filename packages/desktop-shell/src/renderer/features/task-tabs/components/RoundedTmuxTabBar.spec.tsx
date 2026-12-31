import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { wheelScroll } from './TabStrip';
import { RoundedTmuxTabBar } from './RoundedTmuxTabBar';

const noop = () => undefined;

describe('barra de abas sem rolagem por cima', () => {
  const html = renderToStaticMarkup(
    <RoundedTmuxTabBar tabs={[]} activeTab={null} onSelectTab={noop} onCloseTab={noop} onSetTabTag={() => undefined} onRenameTab={noop}
      onRenameTask={async () => null} onOpenNewTab={noop} newTabSource={{ workspaceId: 'w', project: { id: 'p', mainBranches: [], repositorySettings: {} } } as never} />
  );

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
