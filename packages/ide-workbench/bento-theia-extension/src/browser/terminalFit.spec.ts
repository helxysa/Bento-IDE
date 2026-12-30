import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fitWhenSettled, type FittableTerminal, keepTerminalFitting, startFitted } from './terminalFit.js';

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

describe('painel do Claude abrindo (R85)', () => {
  it.each([['abriu', () => Promise.resolve()], ['a abertura falhou', () => Promise.reject(new Error('não abriu'))]])('larguras do meio do caminho não chegam ao terminal: mede uma vez no fim (%s)', async (_, end) => {
    const seen: string[] = [];
    let width = 'estreita';
    class Terminal {
      public doResizeTerminal(): void {
        seen.push(width);
      }
    }
    const terminal = new Terminal();
    let settle: () => void = () => undefined;
    const settled = new Promise<void>((resolve) => (settle = resolve)).then(end);
    const fitted = fitWhenSettled(terminal, settled, () => terminal.doResizeTerminal());
    terminal.doResizeTerminal();
    width = 'final';
    settle();
    await fitted;
    expect(seen).toEqual(['final']);
    terminal.doResizeTerminal();
    expect(seen).toEqual(['final', 'final']);
  });
});

describe('terminal novo do Claude (R85)', () => {
  class NewTerminal {
    public isDisposed = false;
    public isVisible = true;
    public cols = 80;
    public readonly startedAt: number[] = [];
    public doResizeTerminal(): void {
      this.cols = 40;
    }
    public async start(): Promise<void> {
      this.startedAt.push(this.cols);
    }
  }

  it('liga na sessão uma vez, já na largura do painel, sem passar pelas 80 colunas do Theia', async () => {
    const terminal = new NewTerminal();
    let settle: () => void = () => undefined;
    const started = startFitted(terminal, new Promise<void>((resolve) => (settle = resolve)));
    await Promise.resolve();
    expect(terminal.startedAt).toEqual([]);
    settle();
    await started;
    expect(terminal.startedAt).toEqual([40]);
  });

  it('escondido não dá para medir: liga assim mesmo e mede quando aparecer', async () => {
    const terminal = Object.assign(new NewTerminal(), { isVisible: false });
    await startFitted(terminal, Promise.resolve());
    expect(terminal.startedAt).toEqual([80]);
  });

  it('fechado enquanto o painel abria, não liga na sessão', async () => {
    const terminal = Object.assign(new NewTerminal(), { isDisposed: true });
    await startFitted(terminal, Promise.resolve());
    expect(terminal.startedAt).toEqual([]);
  });
});
