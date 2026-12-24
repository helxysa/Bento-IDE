import { type SceneElement } from './FlowBoardLayout';

/** Quadro resumido para quem lê (a IA ou a tela de lembretes): só texto, ordem de leitura, sem posição nem estilo. */
export interface BoardDigest {
  readonly summary: string;
  readonly items: ReadonlyArray<string>;
  readonly links: ReadonlyArray<string>;
  readonly truncated: boolean;
}

const MAX_ITEMS = 200;
/** Um checklist inteiro é um item só: cortar cedo obrigaria a IA a abrir o arquivo do quadro. */
const MAX_TEXT = 1500;
const SHAPES = new Set(['rectangle', 'ellipse', 'diamond', 'frame']);

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const clean = (text: string): string => {
  const joined = text.split('\n').map((line) => line.trim()).filter(Boolean).join(' / ');
  return joined.length > MAX_TEXT ? `${joined.slice(0, MAX_TEXT - 1)}…` : joined;
};
/** Sem acento e sem maiúscula: "Revisão" acha "revisao". */
export const foldText = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

interface Placed {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

const textOfText = (item: SceneElement): string => str(item['originalText']) || str(item['text']);
const isBoundText = (item: SceneElement): boolean => item['type'] === 'text' && str(item['containerId']) !== '';

/** Texto preso a cada forma ou seta (id do dono → texto). */
export function boundTexts(visible: ReadonlyArray<SceneElement>): Map<string, string> {
  return new Map(visible.filter(isBoundText).map((item) => [str(item['containerId']), clean(textOfText(item))]));
}

/** Texto próprio do elemento: forma com o texto preso a ela, texto solto ou nome de moldura. */
function ownText(item: SceneElement, bound: Map<string, string>): string {
  const type = str(item['type']);
  if (SHAPES.has(type)) {
    return bound.get(str(item['id'])) ?? clean(str(item['name']));
  }
  return type === 'text' && !isBoundText(item) ? clean(textOfText(item)) : '';
}

export function textsOf(visible: ReadonlyArray<SceneElement>, bound: Map<string, string>): Map<string, Placed> {
  const placed = new Map<string, Placed>();
  for (const item of visible) {
    const text = ownText(item, bound);
    if (text) {
      placed.set(str(item['id']), { id: str(item['id']), text, x: Number(item['x'] ?? 0), y: Number(item['y'] ?? 0) });
    }
  }
  return placed;
}

function linksOf(visible: ReadonlyArray<SceneElement>, placed: Map<string, Placed>, labels: Map<string, string>): Array<{ from: Placed; to: Placed; label: string }> {
  const endOf = (binding: unknown): Placed | undefined => placed.get(str((binding as { elementId?: unknown } | null)?.elementId));
  return visible.flatMap((item) => {
    const from = item['type'] === 'arrow' ? endOf(item['startBinding']) : undefined;
    const to = from ? endOf(item['endBinding']) : undefined;
    return from && to ? [{ from, to, label: labels.get(str(item['id'])) ?? '' }] : [];
  });
}

/** Resume o quadro; com `filter`, só os itens que contêm o texto (sem acento/maiúscula) e as ligações deles. */
export function digestBoard(elements: ReadonlyArray<SceneElement>, filter?: string): BoardDigest {
  const visible = elements.filter((item) => item['isDeleted'] !== true);
  const bound = boundTexts(visible);
  const placed = textsOf(visible, bound);
  const needle = filter ? foldText(filter.trim()) : '';
  const keep = (item: Placed) => !needle || foldText(item.text).includes(needle);
  const ordered = [...placed.values()].sort((a, b) => a.y - b.y || a.x - b.x).filter(keep);
  const links = linksOf(visible, placed, bound)
    .filter((link) => keep(link.from) || keep(link.to))
    .map((link) => (link.label ? `${link.from.text} -[${link.label}]-> ${link.to.text}` : `${link.from.text} -> ${link.to.text}`));
  const images = visible.filter((item) => item['type'] === 'image').length;
  const scope = needle ? ` com "${filter?.trim()}"` : '';
  return {
    summary: `${ordered.length} itens${scope}, ${links.length} ligações${images > 0 ? `, ${images} imagens` : ''}.`,
    items: ordered.slice(0, MAX_ITEMS).map((item) => item.text),
    links: links.slice(0, MAX_ITEMS),
    truncated: ordered.length > MAX_ITEMS || links.length > MAX_ITEMS
  };
}
