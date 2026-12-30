import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FittableTerminal, keepTerminalFitting } from './terminalFit.js';

describe('terminal cabe no painel (R85)', () => {
  let resized: () => void = () => undefined;
  const size = { width: 303, height: 384 };
  const term = { rows: 24, cols: 35 };
  let refits = 0;

  beforeEach(() => {
    refits = 0;
    Object.assign(size, { width: 303, height: 384 });
    term.rows = 24;
    vi.stubGlobal('ResizeObserver', class {
      public constructor(callback: () => void) {
        resized = callback;
      }
      public observe(): void {}
      public disconnect(): void {}
    });
    const screen = { getBoundingClientRect: () => size } as unknown as Element;
    const widget: FittableTerminal = {
      isDisposed: false,
      onDidDispose: () => undefined,
      term: {
        get rows() {
          return term.rows;
        },
        get cols() {
          return term.cols;
        },
        element: { querySelector: () => screen },
        onRender: (listener) => {
          queueMicrotask(listener);
          return { dispose: () => undefined };
        }
      }
    };
    keepTerminalFitting(widget, () => refits++);
  });

  afterEach(() => vi.unstubAllGlobals());

  const draw = (rows: number, cell: number) => {
    term.rows = rows;
    size.height = rows * cell;
    resized();
  };

  it('célula que cresce depois do ajuste pede outro; mudar só o número de linhas não pede', async () => {
    await Promise.resolve();
    draw(24, 16);
    draw(54, 16);
    expect(refits).toBe(1);
    draw(54, 18);
    draw(48, 18);
    expect(refits).toBe(2);
    draw(48, 16);
    expect(refits).toBe(3);
  });

  it('escondido não conta', async () => {
    await Promise.resolve();
    size.height = 0;
    resized();
    expect(refits).toBe(0);
  });
});
