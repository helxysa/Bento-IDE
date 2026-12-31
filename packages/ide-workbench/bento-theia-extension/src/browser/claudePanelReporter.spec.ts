import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClaudePanelReporter, type ClaudePanelView } from './claudePanelReporter.js';

/** Cenários M2, M3 e L4: o que o Theia conta (ou não) ao Bento. */
describe('avisos do painel do CLI', () => {
  let resized: () => void = () => undefined;
  const sent: unknown[] = [];
  const panel = { collapsed: false, width: 500, window: 1500, empty: false };
  const listeners = new Map<string, (event?: unknown) => void>();
  const view: ClaudePanelView = {
    node: () => ({}) as HTMLElement,
    shownWidth: () => panel.width,
    collapsedOutsideBento: () => panel.collapsed,
    relayout: () => undefined,
    hide: () => undefined,
    windowWidth: () => panel.window,
    leftWidth: () => 0,
    mainEmpty: () => panel.empty,
    resize: (width) => (panel.width = width)
  };
  const handle = { target: { closest: () => ({}) } };
  const reporter = () =>
    new ClaudePanelReporter(view, () => ({ reportWidth: (width) => sent.push(width), reportState: (state) => sent.push(state) }));

  beforeEach(() => {
    vi.useFakeTimers();
    sent.length = 0;
    Object.assign(panel, { collapsed: false, width: 500, window: 1500, empty: false });
    vi.stubGlobal('window', { addEventListener: (name: string, listener: () => void) => listeners.set(name, listener), setTimeout, clearTimeout });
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

  const open = async (saved: number | null) => {
    const target = reporter();
    panel.width = target.applying(saved);
    target.watch();
    await settle();
    return target;
  };

  it('só o arrasto do divisor é guardado (L3)', async () => {
    await open(null);
    listeners.get('pointerdown')!(handle);
    panel.width = 350;
    resized();
    listeners.get('pointerup')!();
    await settle();
    resized();
    await settle();
    expect([sent, panel.width]).toEqual([[350], 350]);
  });

  it('arraste fora dos limites é ajustado e é isso que se guarda', async () => {
    await open(null);
    for (const [dragged, kept] of [[150, 280], [1400, 1020]] as const) {
      sent.length = 0;
      listeners.get('pointerdown')!(handle);
      panel.width = dragged;
      listeners.get('pointerup')!();
      await settle();
      expect([sent, panel.width]).toEqual([[kept], kept]);
    }
  });

  it('dois arrastes em seguida: vale o segundo, sem gravar o meio', async () => {
    await open(null);
    listeners.get('pointerdown')!(handle);
    panel.width = 400;
    listeners.get('pointerup')!();
    await vi.advanceTimersByTimeAsync(50);
    listeners.get('pointerdown')!(handle);
    panel.width = 450;
    await settle();
    panel.width = 500;
    listeners.get('pointerup')!();
    await settle();
    expect([sent, panel.width]).toEqual([[500], 500]);
  });

  it('um clique no divisor logo depois do arrasto não perde a largura', async () => {
    await open(null);
    listeners.get('pointerdown')!(handle);
    panel.width = 450;
    listeners.get('pointerup')!();
    listeners.get('pointerdown')!(handle);
    listeners.get('pointerup')!();
    await settle();
    expect([sent, panel.width]).toEqual([[450], 450]);
  });

  it('recolher enquanto ainda abre também avisa o Bento', async () => {
    const target = reporter();
    panel.width = target.applying(null);
    target.watch();
    panel.collapsed = true;
    resized();
    await settle();
    expect(sent).toEqual(['closed']);
  });

  it('mudança que não é arrasto volta para a devida, sem guardar (L4)', async () => {
    await open(null);
    panel.width = 320;
    resized();
    await settle();
    expect([sent, panel.width]).toEqual([[], 600]);
  });

  it('janela encolhida aperta só na tela; crescendo, a escolha volta (L5)', async () => {
    await open(900);
    panel.window = 1000;
    listeners.get('resize')!();
    await settle();
    const narrow = panel.width;
    panel.window = 1600;
    listeners.get('resize')!();
    await settle();
    expect([sent, narrow, panel.width]).toEqual([[], 520, 900]);
  });

  it('painel recolhido por fora avisa o Bento (M3)', async () => {
    await open(null);
    panel.collapsed = true;
    resized();
    await settle();
    expect(sent).toEqual(['closed']);
  });

  it('recarregar o Theia não é a pessoa fechando o CLI', () => {
    const target = reporter();
    listeners.get('beforeunload')!();
    target.closed();
    expect(sent).toEqual([]);
  });

  it('área vazia: o CLI ocupa tudo, sem gravar; com um arquivo, volta à escolhida', async () => {
    const target = await open(500);
    panel.empty = true;
    target.areasChanged();
    expect(panel.width).toBe(1500);
    resized();
    await settle();
    panel.empty = false;
    target.areasChanged();
    expect([panel.width, sent]).toEqual([500, []]);
  });

  it('área vazia: arrastar não grava e o CLI volta a ocupar tudo', async () => {
    const target = await open(500);
    panel.empty = true;
    target.areasChanged();
    listeners.get('pointerdown')!(handle);
    panel.width = 700;
    listeners.get('pointerup')!();
    await settle();
    expect([sent, panel.width]).toEqual([[], 1500]);
  });
});
