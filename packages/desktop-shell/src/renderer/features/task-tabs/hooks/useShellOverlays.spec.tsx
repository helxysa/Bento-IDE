import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useShellOverlays } from './useShellOverlays';

describe('useShellOverlays (foto da view do Theia antes de esconder)', () => {
  const calls: string[] = [];
  let finishPhoto: () => Promise<void>;

  function mount(creatingTabs = 0): ReturnType<typeof useShellOverlays> {
    let overlays: ReturnType<typeof useShellOverlays> | undefined;
    const controller = {
      activeTabId: 'aba-1',
      creatingTabs,
      hideViews: async () => void calls.push('escondeu'),
      switchTab: async (tabId: string) => void calls.push(`mostrou ${tabId}`)
    };
    function Probe() {
      overlays = useShellOverlays(controller);
      return null;
    }
    renderToStaticMarkup(<Probe />);
    return overlays!;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    const photo = new Promise((resolve) => {
      finishPhoto = async () => {
        resolve({ ok: true, data: 'data:image/png;base64,' });
        await vi.advanceTimersByTimeAsync(0);
      };
    });
    vi.stubGlobal('window', { bentoApi: { taskTabs: { captureView: () => photo } } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('menu aberto: esconde a view quando a foto fica pronta', async () => {
    mount().handleOverlayToggle(true);
    expect(calls).toEqual([]);
    await finishPhoto();
    expect(calls).toEqual(['escondeu']);
  });

  it('menu fechado antes da foto: a view volta e continua à vista', async () => {
    const overlays = mount();
    overlays.handleOverlayToggle(true);
    overlays.handleOverlayToggle(false);
    await vi.advanceTimersByTimeAsync(500);
    await finishPhoto();
    expect(calls).toEqual(['mostrou aba-1']);
  });

  it('menu do "+" fechado com a aba nova ainda abrindo: a antiga não volta para a frente', async () => {
    const overlays = mount(1);
    overlays.handleOverlayToggle(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toEqual([]);
  });

  it('Central de Agentes fechada por quem navega antes da foto: não esconde a aba de destino', async () => {
    const overlays = mount();
    void overlays.openAgents();
    overlays.dismissAgents();
    await finishPhoto();
    expect(calls).toEqual([]);
  });
});
