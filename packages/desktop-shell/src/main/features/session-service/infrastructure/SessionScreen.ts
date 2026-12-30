import { Terminal } from '@xterm/headless';
import { restoreScreen, screenLines } from './screenText';
import { type TerminalSize } from './sessionProtocol';

const SCROLLBACK_LINES = 5000;
/** Console que não redesenha ao mudar de tamanho: depois disso a tela muda assim mesmo. */
const REPAINT_LIMIT_MS = 300;

/** A tela de uma sessão, guardada por um emulador sem janela: é ela que volta quando alguém se liga. */
export class SessionScreen {
  private readonly terminal: Terminal;
  private currentTitle = '';
  private cursorHidden = false;
  /** Tamanho novo à espera do ponto certo da saída. */
  private sizing: { readonly rows: number; readonly apply: () => void; readonly cancel: () => void } | null = null;

  public constructor(size: TerminalSize, windowsBuild: number) {
    this.terminal = new Terminal({
      ...size,
      scrollback: SCROLLBACK_LINES,
      allowProposedApi: true,
      windowsPty: { backend: 'conpty', buildNumber: windowsBuild }
    });
    this.terminal.onTitleChange((title) => {
      this.currentTitle = title;
    });
    for (const final of ['h', 'l'] as const) {
      this.terminal.parser.registerCsiHandler({ prefix: '?', final }, (params) => {
        this.cursorHidden = params.includes(25) ? final === 'l' : this.cursorHidden;
        return false;
      });
    }
    // Ao mudar de tamanho o console redesenha a tela: vai ao alto dela ou, se ainda há linha por rolar, primeiro ao pé.
    // shortcut: programa que vá ao alto nesses milissegundos adianta a mudança e pode custar uma linha; ver se alguém notar.
    this.terminal.parser.registerCsiHandler({ final: 'H' }, ([row, column]) => {
      const { sizing } = this;
      if (sizing && Number(column ?? 0) <= 1 && (Number(row) <= 1 || row === sizing.rows)) {
        sizing.apply();
      }
      return false;
    });
  }

  public get title(): string {
    return this.currentTitle;
  }

  /** Onde o próximo texto entra; null com a tela ainda vazia. */
  public cursor(): { readonly row: number; readonly column: number } | null {
    const { cursorX, cursorY, baseY } = this.terminal.buffer.active;
    return cursorX + cursorY + baseY === 0 ? null : { row: cursorY, column: cursorX };
  }

  /** `done` roda com este pedaço já na tela e antes do seguinte. */
  public write(data: string, done: () => void): void {
    this.terminal.write(data, done);
  }

  public resize({ cols, rows }: TerminalSize): void {
    this.terminal.resize(cols, rows);
  }

  /**
   * Muda junto com o console, no ponto certo da saída. Antes disso perderia linhas: o que o console
   * ainda escreveu no tamanho antigo seria coberto quando ele redesenha a tela no novo.
   */
  public resizeWithConsole(size: TerminalSize): Promise<void> {
    const { cursorX, cursorY } = this.terminal.buffer.active;
    // Já no alto, o console redesenha sem ir até lá; e não há linha a perder.
    if (cursorX + cursorY === 0) {
      this.resize(size);
      return Promise.resolve();
    }
    return new Promise((done) => {
      const finish = (): void => {
        clearTimeout(limit);
        this.sizing = null;
        done();
      };
      const apply = (): void => {
        this.resize(size);
        finish();
      };
      const limit = setTimeout(apply, REPAINT_LIMIT_MS);
      this.sizing = { rows: size.rows, apply, cancel: finish };
    });
  }

  /** O que outro terminal do mesmo tamanho precisa receber para ficar igual a esta tela. */
  public restoreText(): string {
    return `${restoreScreen(this.terminal)}${this.cursorHidden ? '\x1b[?25l' : ''}`;
  }

  /** Linhas com cores, a quebrada pela largura inteira numa só (como o `capture-pane -epJ` do tmux). */
  public text(): string {
    return `${screenLines(this.terminal.buffer.normal).join('\n')}\n`;
  }

  /** Só o que está à vista, também em programa de tela cheia. */
  public visibleText(): string {
    const { cols, buffer: { active } } = this.terminal;
    return screenLines(active, cols, active.baseY).join('\n');
  }

  public dispose(): void {
    this.sizing?.cancel();
    this.terminal.dispose();
  }
}
