import { type FlowDiagram, type FlowLink, type FlowStep } from './FlowBoardLayout';
import { type BoardFormat, cardDiagram, resolveBoardFormat } from './BoardTextFormats';

const MAX_STEPS = 24;
/** Texto de um item: a caixa cresce para caber (pensamento inteiro numa nota). */
const MAX_TEXT = 600;
const ARROW = /\s*(?:-\[([^\]]{1,60})\]->|->|→)\s*/;
const BULLET = /^(\s*)(?:[-*+•]|\d+[.)])\s+/;

interface OutlineLine {
  readonly depth: number;
  readonly text: string;
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** "Login: entra com SSO" vira passo "Login" com a descrição embaixo. */
function stepFrom(id: string, text: string): FlowStep {
  const colon = text.indexOf(': ');
  if (colon > 0 && colon <= 40) {
    return { id, label: cut(text.slice(0, colon).trim(), MAX_TEXT), description: cut(text.slice(colon + 2).trim(), MAX_TEXT) };
  }
  return { id, label: cut(text, MAX_TEXT) };
}

function outlineLines(body: ReadonlyArray<string>): OutlineLine[] {
  return body.map((raw) => {
    const bullet = BULLET.exec(raw);
    const indent = (bullet?.[1] ?? /^\s*/.exec(raw)?.[0] ?? '').replace(/\t/g, '  ').length;
    return { depth: Math.floor(indent / 2), text: raw.replace(BULLET, '').trim() };
  });
}

class StepBook {
  public readonly steps: FlowStep[] = [];
  private readonly byLabel = new Map<string, string>();

  public idFor(text: string): string {
    const key = text.trim().toLowerCase();
    const known = this.byLabel.get(key);
    if (known) {
      return known;
    }
    if (this.steps.length >= MAX_STEPS) {
      throw new Error(`O quadro recebe até ${MAX_STEPS} itens por vez: divida o texto.`);
    }
    const id = `p${this.steps.length + 1}`;
    this.steps.push(stepFrom(id, text.trim()));
    this.byLabel.set(key, id);
    return id;
  }
}

/** Linhas com setas: "A -> B -> C" ou "A -[sim]-> B". Linhas sem seta viram itens soltos. */
function fromArrows(lines: ReadonlyArray<OutlineLine>, book: StepBook): FlowLink[] {
  const links: FlowLink[] = [];
  for (const { text } of lines) {
    const parts = text.split(ARROW);
    // split com grupo: [nó, rótulo?, nó, rótulo?, nó...]
    let previous = book.idFor(parts[0] ?? '');
    for (let at = 1; at + 1 < parts.length; at += 2) {
      const next = book.idFor(parts[at + 1] ?? '');
      const label = parts[at];
      links.push({ from: previous, to: next, ...(label ? { label } : {}) });
      previous = next;
    }
  }
  return links;
}

/** Lista: itens do mesmo nível seguem em ordem; item recuado sai do item de cima (pai → filho). */
function fromOutline(lines: ReadonlyArray<OutlineLine>, book: StepBook): FlowLink[] {
  const links: FlowLink[] = [];
  const lastAtDepth: string[] = [];
  for (const line of lines) {
    const id = book.idFor(line.text);
    const depth = Math.min(line.depth, lastAtDepth.length);
    const from = depth > 0 ? lastAtDepth[depth - 1] : lastAtDepth[0];
    if (from && from !== id) {
      links.push({ from, to: id });
    }
    lastAtDepth.length = depth;
    lastAtDepth.push(id);
  }
  return links;
}

/**
 * Texto livre → Quadro, sem a IA montar ids, caixas nem setas (menos tokens): `# Título` na primeira
 * linha. Só `flow` desenha caixas ligadas (linhas com `->` viram setas; lista com recuo vira passos
 * ligados; "Nome: detalhe" põe o detalhe embaixo). Texto e checklist vão soltos, sem caixa; lista e
 * notas viram cartões (`BoardTextFormats`); `auto` escolhe pelo texto.
 */
export function parseBoardText(text: string, title?: string, format: BoardFormat = 'auto'): FlowDiagram {
  const rows = text.split('\n').filter((row) => row.trim().length > 0);
  const heading = rows[0]?.trim().startsWith('#') ? rows.shift()?.replace(/^#+\s*/, '').trim() : undefined;
  if (rows.length === 0) {
    throw new Error('Mande o texto do que vai para o quadro.');
  }
  const resolved = resolveBoardFormat(format, rows);
  const finalTitle = titleOf(title?.trim() || heading, resolved);
  return resolved === 'flow' ? flowDiagram(rows, finalTitle) : cardDiagram(resolved, rows, finalTitle);
}

/** Texto solto só leva título se a pessoa der um; cartões e fluxo sempre têm. */
function titleOf(given: string | undefined, format: BoardFormat): string {
  const fallback = format === 'text' || format === 'checklist' ? '' : 'Notas';
  return cut(given || fallback, 120);
}

/** Caixas ligadas: setas do texto ou a ordem (e o recuo) da lista. */
function flowDiagram(rows: ReadonlyArray<string>, title: string): FlowDiagram {
  const lines = outlineLines(rows);
  const book = new StepBook();
  const links = lines.some((line) => ARROW.test(line.text)) ? fromArrows(lines, book) : fromOutline(lines, book);
  return { title, steps: book.steps, links };
}
