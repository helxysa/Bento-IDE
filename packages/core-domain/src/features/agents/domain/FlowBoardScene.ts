import {
  type FlowBoardPatch,
  type FlowBox,
  type FlowDiagram,
  type FlowLayoutOptions,
  type FlowLink,
  type PlacedStep,
  type SceneElement,
  CARD_FILL,
  CARD_LINE,
  FLOW_FILL,
  FLOW_IMAGE_WIDTH,
  originBelow,
  placeSteps,
  sceneElement,
  textBoxIn,
  textElement
} from './FlowBoardLayout';

const MAX_LINE = 30;

/** Quebra o texto em linhas de até ~30 caracteres, sem cortar palavra. */
export function wrapText(text: string, max: number = MAX_LINE): string {
  return text
    .split('\n')
    .map((paragraph) =>
      paragraph.split(/\s+/).reduce<string[]>((lines, word) => {
        const last = lines[lines.length - 1];
        if (last !== undefined && `${last} ${word}`.trim().length <= max) {
          lines[lines.length - 1] = `${last} ${word}`.trim();
        } else {
          lines.push(word);
        }
        return lines;
      }, [])
    )
    .flat()
    .join('\n');
}

/** Passos com id único e ligações entre passos que existem; sem ligações, liga na ordem. */
export function checkedLinks(diagram: FlowDiagram): ReadonlyArray<FlowLink> {
  const ids = diagram.steps.map((step) => step.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error('Cada passo do fluxo precisa de um id diferente.');
  }
  if (diagram.connect === false) {
    return [];
  }
  const links = diagram.links.length > 0 ? diagram.links : ids.slice(1).map((to, at) => ({ from: ids[at] ?? '', to }));
  const unknown = links.find((link) => !ids.includes(link.from) || !ids.includes(link.to));
  if (unknown) {
    throw new Error(`Ligação com passo que não existe: ${unknown.from} → ${unknown.to}.`);
  }
  return links;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

const bottomOf = (box: FlowBox): Point => ({ x: box.x + box.width / 2, y: box.y + box.height });

/** Caminho da seta: para a direita na mesma linha, descendo para a linha de baixo, ou por baixo quando volta. */
function arrowPath(source: PlacedStep, target: PlacedStep): Point[] {
  const { box: from } = source;
  const { box: to } = target;
  if (from.y === to.y && to.x > from.x) {
    return [{ x: from.x + from.width, y: from.y + from.height / 2 }, { x: to.x, y: to.y + to.height / 2 }];
  }
  const start = bottomOf(from);
  if (target.top > from.y + from.height) {
    const end = { x: to.x + to.width / 2, y: target.top };
    const middle = (start.y + end.y) / 2;
    return [start, { x: start.x, y: middle }, { x: end.x, y: middle }, end];
  }
  const end = bottomOf(to);
  const below = Math.max(start.y, end.y) + 48;
  return [start, { x: start.x, y: below }, { x: end.x, y: below }, end];
}

interface StepIds {
  readonly rect: string;
  readonly text: string;
  readonly image: string | null;
  readonly group: string;
}

interface ArrowEnds {
  readonly source: PlacedStep;
  readonly target: PlacedStep;
  readonly ids: Map<string, StepIds>;
}

/** A seta sai da caixa de origem e chega na caixa de destino, ou no print dela quando chega por cima. */
function bindingTargets(link: FlowLink, ends: ArrowEnds, path: ReadonlyArray<Point>): { startId: string; endId: string } {
  const targetIds = ends.ids.get(link.to);
  const arrivesOnTop = path.length === 4 && ends.target.top < ends.target.box.y;
  const endId = arrivesOnTop && targetIds?.image ? targetIds.image : (targetIds?.rect ?? '');
  return { startId: ends.ids.get(link.from)?.rect ?? '', endId };
}

function boundsOf(path: ReadonlyArray<Point>): FlowBox {
  const origin = path[0] ?? { x: 0, y: 0 };
  const xs = path.map((point) => point.x - origin.x);
  const ys = path.map((point) => point.y - origin.y);
  return { x: origin.x, y: origin.y, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

function arrowLabel(text: string, ids: { readonly label: string; readonly arrow: string }, middle: Point, now: number): SceneElement {
  const wrapped = wrapText(text, 20);
  const box = textBoxIn({ x: middle.x - 80, y: middle.y, width: 160, height: 0 }, wrapped, 16);
  return textElement({ id: ids.label, box, now }, wrapped, { containerId: ids.arrow });
}

function arrowElements(link: FlowLink, ends: ArrowEnds, options: FlowLayoutOptions) {
  const path = arrowPath(ends.source, ends.target);
  const box = boundsOf(path);
  const id = options.newId();
  const labelId = link.label ? options.newId() : null;
  const { startId, endId } = bindingTargets(link, ends, path);
  const arrow = sceneElement('arrow', { id, box, now: options.now }, {
    points: path.map((point) => [point.x - box.x, point.y - box.y]),
    lastCommittedPoint: null,
    startBinding: { elementId: startId, focus: 0, gap: 4 },
    endBinding: { elementId: endId, focus: 0, gap: 4 },
    startArrowhead: null,
    endArrowhead: 'arrow',
    elbowed: false,
    boundElements: labelId ? [{ type: 'text', id: labelId }] : null
  });
  const middle = path[Math.floor(path.length / 2)] ?? box;
  const label = labelId && link.label ? [arrowLabel(link.label, { label: labelId, arrow: id }, middle, options.now)] : [];
  return { arrow, label, startId, endId };
}

function stepElements(placed: PlacedStep, ids: StepIds, options: FlowLayoutOptions, files: Record<string, SceneElement>): SceneElement[] {
  const { step, box } = placed;
  const text = wrapText(step.description ? `${step.label}\n${step.description}` : step.label, step.card ? CARD_LINE : undefined);
  // Cartão: texto à esquerda, colado no topo, como numa folha.
  const textBox = step.card ? { x: box.x + 16, y: box.y + 14, width: box.width - 32, height: box.height - 28 } : textBoxIn(box, text, 16);
  const align = step.card ? { textAlign: 'left', verticalAlign: 'top' } : {};
  const elements: SceneElement[] = [];
  if (step.image && ids.image) {
    const fileId = options.newId();
    files[fileId] = { id: fileId, mimeType: step.image.mimeType, dataURL: step.image.dataUrl, created: options.now, lastRetrieved: options.now };
    const imageBox = { x: box.x, y: placed.top, width: FLOW_IMAGE_WIDTH, height: placed.imageHeight };
    elements.push(sceneElement('image', { id: ids.image, box: imageBox, now: options.now }, { fileId, status: 'saved', scale: [1, 1], crop: null, groupIds: [ids.group], strokeColor: 'transparent' }));
  }
  elements.push(
    sceneElement('rectangle', { id: ids.rect, box, now: options.now }, { backgroundColor: step.card ? CARD_FILL : FLOW_FILL, roundness: { type: 3 }, groupIds: [ids.group], boundElements: [{ type: 'text', id: ids.text }] }),
    textElement({ id: ids.text, box: textBox, now: options.now }, text, { containerId: ids.rect, groupIds: [ids.group], ...align })
  );
  return elements;
}

function withBoundArrows(element: SceneElement, arrowsByElement: Map<string, string[]>): SceneElement {
  const arrows = arrowsByElement.get(String(element['id'])) ?? [];
  if (arrows.length === 0) {
    return element;
  }
  const current = Array.isArray(element['boundElements']) ? (element['boundElements'] as unknown[]) : [];
  return { ...element, boundElements: [...current, ...arrows.map((id) => ({ type: 'arrow', id }))] };
}

/**
 * Fluxo desenhado no Quadro: título, uma caixa por passo (com o print em cima, se houver) e setas
 * ligadas às caixas (mover a caixa leva a seta). Entra abaixo do que já existe; nada é apagado.
 */
export function buildFlowPatch(diagram: FlowDiagram, options: FlowLayoutOptions): FlowBoardPatch {
  const links = checkedLinks(diagram);
  const origin = originBelow(options.existing);
  const title = wrapText(diagram.title, 60);
  const titleBox = { x: origin.x, y: origin.y, width: Math.min(900, title.length * 24 * 0.55), height: title.split('\n').length * 30 };
  const titleElement = textElement({ id: options.newId(), box: titleBox, now: options.now }, title, { fontSize: 24, textAlign: 'left', verticalAlign: 'top' });
  const placed = placeSteps(diagram.steps, { x: origin.x, y: origin.y + titleBox.height + 40 });
  const ids = new Map<string, StepIds>(
    placed.map((item) => [item.step.id, { rect: options.newId(), text: options.newId(), image: item.step.image ? options.newId() : null, group: options.newId() }])
  );
  const files: Record<string, SceneElement> = {};
  const steps = placed.flatMap((item) => stepElements(item, ids.get(item.step.id) as StepIds, options, files));
  const byId = new Map(placed.map((item) => [item.step.id, item]));
  const arrowsByElement = new Map<string, string[]>();
  const arrows = links.flatMap((link) => {
    const built = arrowElements(link, { source: byId.get(link.from) as PlacedStep, target: byId.get(link.to) as PlacedStep, ids }, options);
    for (const elementId of [built.startId, built.endId]) {
      arrowsByElement.set(elementId, [...(arrowsByElement.get(elementId) ?? []), String(built.arrow['id'])]);
    }
    return [built.arrow, ...built.label];
  });
  return { elements: [titleElement, ...steps.map((element) => withBoundArrows(element, arrowsByElement)), ...arrows], files };
}

