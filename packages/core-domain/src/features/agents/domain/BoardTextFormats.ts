import { type FlowDiagram, type FlowStep } from './FlowBoardLayout';

/**
 * Como o texto vai para o Quadro. `flow` é o único com caixas ligadas por setas; `text` e
 * `checklist` são texto solto, sem caixa (lembrete e to-do se escrevem, não viram cartão); `list`,
 * `notes` e `note` são cartões. `auto` decide pelo texto.
 */
export const BOARD_FORMATS = ['auto', 'flow', 'text', 'checklist', 'list', 'notes', 'note'] as const;
export type BoardFormat = (typeof BOARD_FORMATS)[number];
export type CardFormat = Exclude<BoardFormat, 'auto' | 'flow'>;

/** Um cartão aguenta um checklist ou uma lista inteira; o recorte só evita texto sem fim. */
const MAX_CARD_TEXT = 4000;
const MAX_CARDS = 24;
const CHECKBOX = /^(\s*)(?:[-*+]\s+)?\[( |x|X)\]\s+(.*)$/;
const BULLET = /^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/;
const ARROW = /(?:-\[[^\]]{1,60}\]->|->|→)/;

function cut(text: string): string {
  return text.length > MAX_CARD_TEXT ? `${text.slice(0, MAX_CARD_TEXT - 1)}…` : text;
}

function indentOf(spaces: string): string {
  return '   '.repeat(Math.floor(spaces.replace(/\t/g, '  ').length / 2));
}

/** `auto`: seta → fluxo; caixinha `[ ]`/`[x]` → checklist; o resto é texto corrido. */
export function resolveBoardFormat(format: BoardFormat, rows: ReadonlyArray<string>): Exclude<BoardFormat, 'auto'> {
  if (format !== 'auto') {
    return format;
  }
  if (rows.some((row) => ARROW.test(row))) {
    return 'flow';
  }
  if (rows.some((row) => CHECKBOX.test(row))) {
    return 'checklist';
  }
  return 'text';
}

/** Checklist: ☑ feito, ☐ a fazer; item sem caixinha vira a fazer; recuo vira subitem. */
function checklistLine(row: string): string {
  const box = CHECKBOX.exec(row);
  if (box) {
    return `${indentOf(box[1] ?? '')}${box[2] === ' ' ? '☐' : '☑'} ${(box[3] ?? '').trim()}`;
  }
  const bullet = BULLET.exec(row);
  return bullet ? `${indentOf(bullet[1] ?? '')}☐ ${(bullet[2] ?? '').trim()}` : row.trim();
}

/** Lista: marcador e recuo preservados; número fica número. */
function listLine(row: string): string {
  const bullet = BULLET.exec(row);
  if (!bullet) {
    return row.trim();
  }
  const numbered = /^\s*(\d+[.)])/.exec(row)?.[1];
  return `${indentOf(bullet[1] ?? '')}${numbered ?? '•'} ${(bullet[2] ?? '').trim()}`;
}

function card(id: string, text: string): FlowStep {
  return { id, label: cut(text), card: true };
}

/** Notas: cada item de cima (com seus subitens) ou parágrafo vira um post-it próprio. */
function notesOf(rows: ReadonlyArray<string>): string[] {
  const notes: string[] = [];
  for (const row of rows) {
    const nested = /^\s+/.test(row) && notes.length > 0;
    const text = nested ? listLine(row) : (BULLET.exec(row)?.[2] ?? row).trim();
    if (nested) {
      notes[notes.length - 1] = `${notes[notes.length - 1]}\n${text}`;
    } else {
      notes.push(text);
    }
  }
  if (notes.length > MAX_CARDS) {
    throw new Error(`O quadro recebe até ${MAX_CARDS} notas por vez: divida o texto.`);
  }
  return notes;
}

/** `text` fica como foi escrito; só o marcador de item vira "•". */
const LINE_OF: Record<Exclude<CardFormat, 'notes'>, (row: string) => string> = {
  text: (row) => (BULLET.test(row) ? listLine(row) : row.trimEnd()),
  checklist: checklistLine,
  list: listLine,
  note: (row) => row.trim()
};

/** Sem setas: texto, checklist, lista e nota num bloco só (os dois primeiros sem caixa); notas, um post-it por item. */
export function cardDiagram(format: CardFormat, rows: ReadonlyArray<string>, title: string): FlowDiagram {
  if (format === 'notes') {
    return { title, steps: notesOf(rows).map((text, at) => card(`p${at + 1}`, text)), links: [], connect: false };
  }
  const step = card('p1', rows.map(LINE_OF[format]).join('\n'));
  const plain = format === 'text' || format === 'checklist';
  return { title, steps: [plain ? { ...step, plain } : step], links: [], connect: false };
}
