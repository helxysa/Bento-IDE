import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClaudePanelReporter, type ClaudePanelView } from './claudePanelReporter.js';

/** Cenários M2, M3 e L4: o que o Theia conta (ou não) ao Bento. */
describe('avisos do painel do CLI', () => {
  let resized: () => void = () => undefined;
  let unload: () => void = () => undefined;
  const sent: unknown[] = [];
  const panel = { collapsed: false, width: 500 };
  const view: ClaudePanelView = {
    node: () => ({}) as HTMLElement,
    shownWidth: () => panel.width,
    collapsedOutsideBento: () => panel.collapsed,
    relayout: () => undefined,
    hide: () => undefined
  };
  const reporter = () =>
    new ClaudePanelReporter(view, () => ({ reportWidth: (width) => sent.push(width), reportState: (state) => sent.push(state) }));

  beforeEach(() => {
    vi.useFakeTimers();
    sent.length = 0;
    Object.assign(panel, { collapsed: false, width: 500 });
    vi.stubGlobal('window', { addEventListener: (_name: string, listener: () => void) => (unload = listener), setTimeout, clearTimeout });
    vi.stubGlobal('ResizeObserver', class {
      public constructor(callback: () => void) {
        resized = callback;
      }
      public observe(): void {}
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const settle = () => vi.advanceTimersByTimeAsync(1000);

  it('avisa largura nova e painel recolhido por fora', async () => {
    reporter().watch();
    resized();
    await settle();
    panel.collapsed = true;
    resized();
    await settle();
    expect(sent).toEqual([500, 'closed']);
  });

  it('recarregar o Theia não é a pessoa fechando o CLI', () => {
    const target = reporter();
    unload();
    target.closed();
    expect(sent).toEqual([]);
  });
});
