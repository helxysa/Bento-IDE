import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EchoTracker, FluencyProbe, FluencyWindow, type KeyInput } from './fluency.js';

const size = { viewWidth: 2544, viewHeight: 1032, dpr: 1 };
const key = (extra: Partial<KeyInput> = {}): KeyInput => ({ key: 'a', timeStamp: 100, repeat: false, isComposing: false, ...extra });

describe('FluencyWindow', () => {
  it('p95 de 1..100 é 95 e o flush esvazia', () => {
    const window = new FluencyWindow();
    for (let ms = 1; ms <= 100; ms += 1) window.add('paint', ms);
    expect(window.flush(size)).toMatchObject({ paintP95Ms: 95, paintN: 100, echoN: 0, longTaskN: 0 });
    expect(window.flush(size)).toBeNull();
  });

  it('com menos de 20 amostras não há p95; travamento alto não é descartado', () => {
    const window = new FluencyWindow();
    window.add('paint', 10);
    window.add('longTask', 5000);
    const report = window.flush(size);
    expect(report).toMatchObject({ paintN: 1, longTaskMaxMs: 5000, longTaskN: 1 });
    expect(report).not.toHaveProperty('paintP95Ms');
  });

  it('amostra absurda fica no teto de 60 s, para o main não recusar o relatório', () => {
    const window = new FluencyWindow();
    window.add('longTask', 500_000);
    expect(window.flush(size)).toMatchObject({ longTaskMaxMs: 60_000 });
  });

  it('usa as mesmas chaves do contrato do desktop-shell', () => {
    const contract = readFileSync(path.resolve(__dirname, '../../../../desktop-shell/src/shared/contracts/fluency-ipc.ts'), 'utf-8');
    const window = new FluencyWindow();
    for (let i = 0; i < 20; i += 1) (['paint', 'echo', 'longTask'] as const).forEach((kind) => window.add(kind, i));
    const report = window.flush({ ...size, cols: 200, rows: 50, webgl: 1 }) ?? {};
    const declared = [...contract.matchAll(/readonly (\w+)\??: number;/g)].map((match) => match[1]);
    expect(Object.keys(report).sort()).toEqual(declared.sort());
  });
});

describe('FluencyProbe', () => {
  function build(visible = true) {
    const window = new FluencyWindow();
    const frames: Array<() => void> = [];
    const probe = new FluencyProbe(window, { now: () => 130, frame: (next) => frames.push(next), visible: () => visible });
    const run = () => {
      while (frames.length) frames.shift()?.();
    };
    return { probe, window, run };
  }

  it('tecla que esconde a view não conta o tempo em que ficou escondida', () => {
    const { probe, window, run } = build();
    probe.keydown(key());
    probe.hidden();
    run();
    expect(window.flush(size)).toBeNull();
  });

  it('mede do timeStamp até o segundo quadro', () => {
    const { probe, window, run } = build();
    probe.keydown(key());
    run();
    expect(window.flush(size)).toMatchObject({ paintN: 1 });
  });

  it('ignora repetição, modificadora, composição de acento e view escondida', () => {
    const shown = build();
    [key({ repeat: true }), key({ key: 'Shift' }), key({ key: 'Dead' }), key({ isComposing: true })].forEach((input) => shown.probe.keydown(input));
    shown.run();
    expect(shown.window.flush(size)).toBeNull();
    const hidden = build(false);
    hidden.probe.keydown(key());
    hidden.run();
    expect(hidden.window.flush(size)).toBeNull();
  });
});

describe('EchoTracker', () => {
  it('tecla que não envia nada ao shell não infla o eco da próxima', () => {
    const tracker = new EchoTracker();
    tracker.key(100);
    tracker.key(1500);
    tracker.data();
    tracker.parsed();
    expect(tracker.render(1520)).toBe(20);
  });

  it('conta só depois de enviar, receber e redesenhar; duas teclas antes do redesenho contam uma', () => {
    const tracker = new EchoTracker();
    tracker.key(100);
    expect(tracker.render(105)).toBeNull();
    tracker.data();
    tracker.key(110);
    tracker.parsed();
    expect(tracker.render(140)).toBe(40);
    expect(tracker.render(150)).toBeNull();
  });

  it('eco que não vem em 2 s é descartado e a próxima tecla mede de novo', () => {
    const tracker = new EchoTracker();
    tracker.key(100);
    tracker.data();
    tracker.parsed();
    expect(tracker.render(3000)).toBeNull();
    tracker.key(4000);
    tracker.data();
    tracker.parsed();
    expect(tracker.render(4020)).toBe(20);
  });
});
