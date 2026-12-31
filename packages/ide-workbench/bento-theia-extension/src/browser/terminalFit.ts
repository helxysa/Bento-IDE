/**
 * O Theia calcula linhas e colunas uma vez, com o tamanho da célula daquele instante. No app, a
 * célula do terminal recém-criado passa de 16px para 18px logo depois e nada recalculava: o CLI
 * ficava com 54 linhas onde cabem 48, por trás da barra de status (R85). Aqui: célula que muda de
 * tamanho pede um novo ajuste.
 */

interface Disposable {
  dispose(): void;
}

export interface FittableTerminal {
  readonly isDisposed: boolean;
  onDidDispose(listener: () => void): unknown;
  /** Campos do `TerminalWidgetImpl` do Theia 1.77. */
  readonly term?: {
    readonly rows: number;
    readonly cols: number;
    readonly element?: { querySelector(selector: string): Element | null } | undefined;
    onRender(listener: () => void): Disposable;
  } | undefined;
}

/** `TerminalWidgetImpl` do Theia 1.77: aqui ele mede o painel e avisa a sessão. */
interface MeasuringTerminal {
  doResizeTerminal?(): void;
}

/**
 * O painel abre estreito e só depois chega à largura certa. Medido no meio do caminho, o Claude escreve
 * a conversa inteira de novo em cada largura: até `settled` nada é medido, e então `refit` mede uma vez.
 */
export async function fitWhenSettled(terminal: MeasuringTerminal, settled: Promise<unknown>, refit: () => void): Promise<void> {
  terminal.doResizeTerminal = () => undefined;
  // Abertura que falha também devolve a medida.
  await settled.catch(() => undefined);
  delete terminal.doResizeTerminal;
  refit();
}

interface NewTerminal extends MeasuringTerminal {
  readonly isDisposed: boolean;
  readonly isVisible: boolean;
  start(): Promise<unknown>;
}

/**
 * Liga o terminal na sessão já na largura do painel. O Theia ligaria em 80 colunas e mediria depois, e a
 * conversa seria escrita de novo nas duas mudanças.
 */
export async function startFitted(terminal: NewTerminal, settled: Promise<unknown>): Promise<void> {
  // Escondido, não há o que medir: ele mede quando aparecer.
  await fitWhenSettled(terminal, settled, () => terminal.isVisible && terminal.doResizeTerminal?.());
  if (!terminal.isDisposed) {
    await terminal.start();
  }
}

/** Diferença que é só arredondamento. */
const CELL_TOLERANCE_PX = 0.1;

export function keepTerminalFitting(widget: FittableTerminal, refit: () => void): void {
  const term = widget.term;
  if (!term) {
    return;
  }
  let fitted: { readonly width: number; readonly height: number } | null = null;
  const check = (screen: Element) => {
    const box = screen.getBoundingClientRect();
    // Escondido mede zero: confere quando aparecer.
    if (widget.isDisposed || !box.width || !box.height) {
      return;
    }
    const cell = { width: box.width / term.cols, height: box.height / term.rows };
    const changed = !fitted || Math.abs(cell.width - fitted.width) > CELL_TOLERANCE_PX || Math.abs(cell.height - fitted.height) > CELL_TOLERANCE_PX;
    if (changed) {
      fitted = cell;
      refit();
    }
  };
  // A tela do xterm só existe depois do primeiro desenho.
  const rendered = term.onRender(() => {
    const screen = term.element?.querySelector('.xterm-screen');
    if (!screen) {
      return;
    }
    rendered.dispose();
    const observer = new ResizeObserver(() => check(screen));
    observer.observe(screen);
    widget.onDidDispose(() => observer.disconnect());
  });
}
