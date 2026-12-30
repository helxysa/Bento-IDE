import { type IBuffer, type IBufferCell, type IBufferLine, type Terminal } from '@xterm/headless';

const RESET = '\x1b[0m';

function colorCodes(cell: IBufferCell, layer: 'fg' | 'bg'): number[] {
  const isForeground = layer === 'fg';
  const color = isForeground ? cell.getFgColor() : cell.getBgColor();
  const base = isForeground ? 30 : 40;
  if (isForeground ? cell.isFgRGB() : cell.isBgRGB()) {
    return [base + 8, 2, (color >> 16) & 255, (color >> 8) & 255, color & 255];
  }
  if (!(isForeground ? cell.isFgPalette() : cell.isBgPalette())) {
    return [];
  }
  if (color < 16) {
    return [color < 8 ? base + color : base + 60 + color - 8];
  }
  return [base + 8, 5, color];
}

function styleOf(cell: IBufferCell): string {
  const flags: ReadonlyArray<readonly [number, number]> = [
    [1, cell.isBold()],
    [2, cell.isDim()],
    [3, cell.isItalic()],
    [4, cell.isUnderline()],
    [5, cell.isBlink()],
    [7, cell.isInverse()],
    [8, cell.isInvisible()],
    [9, cell.isStrikethrough()]
  ];
  const codes = flags.filter(([, on]) => on !== 0).map(([code]) => code);
  return [...codes, ...colorCodes(cell, 'fg'), ...colorCodes(cell, 'bg')].join(';');
}

function styleChange(from: string, to: string): string {
  if (from === to) {
    return '';
  }
  return to === '' ? RESET : `${from === '' ? '' : RESET}\x1b[${to}m`;
}

/** Uma linha da tela em texto com cores, sem o vazio do fim (a não ser que ela continue na seguinte). */
function lineText(line: IBufferLine, continues: boolean, cols: number): string {
  let text = '';
  let kept = 0;
  let style = '';
  const end = Math.min(line.length, cols);
  for (let column = 0; column < end; column += 1) {
    const cell = line.getCell(column);
    // Largura 0: segunda metade de um caractere largo.
    if (!cell || cell.getWidth() === 0) {
      continue;
    }
    const next = styleOf(cell);
    // Caractere largo cortado ao meio pela borda some, como no terminal.
    const chars = column + cell.getWidth() > end ? '' : cell.getChars();
    text += styleChange(style, next) + (chars || ' ');
    style = next;
    if (chars !== '' || !cell.isBgDefault() || continues) {
      kept = text.length;
    }
  }
  const visible = text.slice(0, kept);
  return visible.includes('\x1b[') ? `${visible}${RESET}` : visible;
}

/**
 * Linhas do buffer, a mais antiga primeiro. Ao estreitar, o emulador nem sempre corta as que já tem:
 * sem `cols`, vêm inteiras.
 */
export function screenLines(buffer: IBuffer, cols = Infinity): string[] {
  const lines: string[] = [];
  for (let row = 0; row < buffer.length; row += 1) {
    const line = buffer.getLine(row);
    if (!line) {
      continue;
    }
    const text = lineText(line, buffer.getLine(row + 1)?.isWrapped === true, cols);
    if (line.isWrapped && lines.length > 0) {
      lines.push(`${lines.pop() ?? ''}${text}`);
    } else {
      lines.push(text);
    }
  }
  return lines;
}

/** O que está à vista, cada linha da tela na sua, mesmo a que enche a largura (como o `capture-pane -ep` do tmux). */
export function visibleRows({ cols, rows, buffer: { active } }: Terminal): string[] {
  return Array.from({ length: rows }, (_, row) => {
    const line = active.getLine(active.baseY + row);
    return line ? lineText(line, false, cols) : '';
  });
}

const cursorAt = (buffer: IBuffer): string => `\x1b[${buffer.cursorY + 1};${buffer.cursorX + 1}H`;

const MOUSE_MODES = { none: null, x10: 9, vt200: 1000, drag: 1002, any: 1003 } as const;

function modesOf(terminal: Terminal): string {
  const { modes } = terminal;
  const on: ReadonlyArray<readonly [number | null, boolean]> = [
    [1, modes.applicationCursorKeysMode],
    [2004, modes.bracketedPasteMode],
    [1004, modes.sendFocusMode],
    [MOUSE_MODES[modes.mouseTrackingMode], true],
    // Coordenadas do mouse no formato que todo programa atual pede junto.
    [1006, modes.mouseTrackingMode !== 'none']
  ];
  return on.map(([mode, active]) => (active && mode !== null ? `\x1b[?${mode}h` : '')).join('');
}

/** Sequência que refaz histórico, tela, cursor e modos num terminal vazio do mesmo tamanho. */
export function restoreScreen(terminal: Terminal): string {
  const { cols, buffer: { normal, alternate, active } } = terminal;
  const main = `${screenLines(normal, cols).join('\r\n')}${cursorAt(normal)}`;
  // Programa de tela cheia (editor, pager): a tela dele vai por cima da comum.
  const full = active.type === 'alternate' ? `\x1b[?1049h\x1b[H${screenLines(alternate, cols).join('\r\n')}${cursorAt(alternate)}` : '';
  return `${main}${full}${modesOf(terminal)}`;
}
