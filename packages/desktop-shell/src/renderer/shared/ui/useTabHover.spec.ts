import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHoverIntent, HOVER_INTENT_MS, hoverHandlers } from './useTabHover';

afterEach(() => vi.useRealTimers());

function setup() {
  vi.useFakeTimers();
  const loaded: string[] = [];
  return { loaded, hover: createHoverIntent((projectId, tabId) => loaded.push(`${projectId}/${tabId}`)) };
}

describe('hover numa aba: intenção de abrir', () => {
  it('só com o mouse parado o tempo todo', () => {
    const { hover, loaded } = setup();
    hover.enter('p', 't');
    vi.advanceTimersByTime(HOVER_INTENT_MS - 1);
    expect(loaded).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(loaded).toEqual(['p/t']);
  });

  it('sair, clicar ou desmontar antes não carrega', () => {
    const { hover, loaded } = setup();
    hover.enter('p', 't');
    hover.cancel();
    vi.advanceTimersByTime(HOVER_INTENT_MS * 2);
    expect(loaded).toEqual([]);
  });

  it('passar por várias abas carrega só a última', () => {
    const { hover, loaded } = setup();
    hover.enter('p', 'a');
    vi.advanceTimersByTime(100);
    hover.enter('p', 'b');
    vi.advanceTimersByTime(HOVER_INTENT_MS);
    expect(loaded).toEqual(['p/b']);
  });
});

describe('hover nas linhas e abas', () => {
  it('a aba atual ou em renomeação não carrega; as outras sim; clicar cancela', () => {
    const { hover, loaded } = setup();
    hoverHandlers(hover, 'p', 'atual', true).onMouseEnter();
    vi.advanceTimersByTime(HOVER_INTENT_MS);
    const other = hoverHandlers(hover, 'p', 'outra', false);
    other.onMouseEnter();
    other.onMouseDown();
    vi.advanceTimersByTime(HOVER_INTENT_MS);
    expect(loaded).toEqual([]);
    other.onMouseEnter();
    vi.advanceTimersByTime(HOVER_INTENT_MS);
    expect(loaded).toEqual(['p/outra']);
  });
});
