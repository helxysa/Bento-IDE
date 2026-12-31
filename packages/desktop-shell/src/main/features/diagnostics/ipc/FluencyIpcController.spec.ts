import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { on: vi.fn() } }));

import { FluencyIpcController, toFluencyReport } from './FluencyIpcController';

const report = { paintN: 30, paintP95Ms: 24, echoN: 2, longTaskN: 0, viewWidth: 2544, viewHeight: 1032, dpr: 1 };

describe('toFluencyReport', () => {
  it('aceita um relatório parcial de uma view de aba', () => {
    expect(toFluencyReport(true, report)).toEqual(report);
  });

  it('recusa quem não é view de aba, campo extra, texto e número negativo', () => {
    expect(toFluencyReport(false, report)).toBeNull();
    expect(toFluencyReport(true, { ...report, url: 'x' })).toBeNull();
    expect(toFluencyReport(true, { ...report, paintP95Ms: '24' })).toBeNull();
    expect(toFluencyReport(true, { ...report, paintN: -1 })).toBeNull();
  });
});

describe('FluencyIpcController', () => {
  function build() {
    const info = vi.fn();
    let now = 1_000_000;
    const controller = new FluencyIpcController({
      tabIdForWebContents: (id) => (id === 1 ? 'aba' : null),
      logger: { info },
      screen: () => ({ hz: 100, scale: 1 }),
      backend: 'xwayland',
      now: () => now
    });
    return { controller, info, advance: (ms: number) => (now += ms) };
  }

  it('grava uma entrada com o que o main sabe da tela', () => {
    const { controller, info } = build();
    controller.accept(1, report);
    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'fluency', event: 'ide.fluency', details: { ...report, hz: 100, scale: 1, backend: 'xwayland' } })
    );
  });

  it('no máximo 1 entrada a cada 5 min no app inteiro', () => {
    const { controller, info, advance } = build();
    controller.accept(1, report);
    advance(4 * 60_000);
    controller.accept(1, report);
    expect(info).toHaveBeenCalledTimes(1);
    advance(60_000);
    controller.accept(1, report);
    expect(info).toHaveBeenCalledTimes(2);
  });
});
