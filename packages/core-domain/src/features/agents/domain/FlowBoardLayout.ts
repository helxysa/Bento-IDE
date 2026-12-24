/** Um passo do fluxo: caixa com o nome (e a descrição embaixo) e, se houver, o print da tela acima. */
export interface FlowStep {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly image?: FlowImage;
  /** Cartão de texto (checklist, lista, nota): alinhado à esquerda, mais largo e com outra cor. */
  readonly card?: boolean;
  /** Texto solto, sem caixa (texto corrido e checklist). */
  readonly plain?: boolean;
}

export interface FlowImage {
  readonly dataUrl: string;
  readonly mimeType: 'image/png' | 'image/jpeg';
  readonly width: number;
  readonly height: number;
}

export interface FlowLink {
  readonly from: string;
  readonly to: string;
  readonly label?: string;
}

export interface FlowDiagram {
  readonly title: string;
  readonly steps: ReadonlyArray<FlowStep>;
  /** Sem ligações, liga os passos na ordem (a menos que `connect` seja false). */
  readonly links: ReadonlyArray<FlowLink>;
  /** false: só cartões soltos, sem setas (checklist, lista, notas). Padrão: liga. */
  readonly connect?: boolean;
}

export type SceneElement = Readonly<Record<string, unknown>>;

export interface FlowBoardPatch {
  readonly elements: ReadonlyArray<SceneElement>;
  readonly files: Readonly<Record<string, SceneElement>>;
}

export interface FlowLayoutOptions {
  /** Elementos que já estão no quadro: o fluxo entra abaixo deles, sem mexer em nada. */
  readonly existing: ReadonlyArray<SceneElement>;
  readonly newId: () => string;
  readonly now: number;
}

export const FLOW_BOX = { width: 240, height: 76 };
export const FLOW_IMAGE_WIDTH = 320;
const GAP_X = 140;
const GAP_Y = 120;
const PER_ROW = 4;
const IMAGE_GAP = 12;
const STROKE = '#1e1e1e';
export const FLOW_FILL = '#e5dbff';
/** Cartão de texto: largo para a linha de checklist caber, amarelo de post-it. */
export const CARD_WIDTH = 440;
export const CARD_FILL = '#fff3bf';
export const CARD_LINE = 54;

export interface FlowBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PlacedStep {
  readonly step: FlowStep;
  readonly box: FlowBox;
  /** Topo do passo (o print, se houver): é onde a seta chega por cima. */
  readonly top: number;
  readonly imageHeight: number;
}

/** Fundo dos elementos visíveis do quadro, para o fluxo novo entrar abaixo. */
export function originBelow(existing: ReadonlyArray<SceneElement>): { x: number; y: number } {
  const visible = existing.filter((item) => item['isDeleted'] !== true && typeof item['y'] === 'number');
  if (visible.length === 0) {
    return { x: 0, y: 0 };
  }
  const bottom = Math.max(...visible.map((item) => Number(item['y']) + Number(item['height'] ?? 0)));
  const left = Math.min(...visible.map((item) => Number(item['x'] ?? 0)));
  return { x: left, y: bottom + 160 };
}

/** Caixa alta o bastante para o texto (~28 caracteres por linha a 16 px); nunca menor que a padrão. */
export function boxHeightOf(step: FlowStep): number {
  const text = step.description ? `${step.label}\n${step.description}` : step.label;
  const perLine = step.card ? CARD_LINE - 4 : 28;
  const lines = text.split('\n').reduce((total, paragraph) => total + Math.max(1, Math.ceil(paragraph.length / perLine)), 0);
  return Math.max(FLOW_BOX.height, lines * 20 + 28);
}

function imageHeightOf(step: FlowStep): number {
  return step.image ? Math.round((FLOW_IMAGE_WIDTH * step.image.height) / Math.max(1, step.image.width)) : 0;
}

export function placeSteps(steps: ReadonlyArray<FlowStep>, origin: { x: number; y: number }): PlacedStep[] {
  // Com prints, a caixa tem a largura do print, logo abaixo dele.
  const width = steps.some((step) => step.image) ? FLOW_IMAGE_WIDTH : steps.some((step) => step.card) ? CARD_WIDTH : FLOW_BOX.width;
  const column = width + GAP_X;
  const placed: PlacedStep[] = [];
  let rowTop = origin.y;
  for (let start = 0; start < steps.length; start += PER_ROW) {
    const row = steps.slice(start, start + PER_ROW);
    const tallestImage = Math.max(0, ...row.map(imageHeightOf));
    const tallestBox = Math.max(...row.map(boxHeightOf));
    row.forEach((step, at) => {
      const imageHeight = imageHeightOf(step);
      const boxY = rowTop + (tallestImage > 0 ? tallestImage + IMAGE_GAP : 0);
      const x = origin.x + at * column;
      placed.push({ step, box: { x, y: boxY, width, height: boxHeightOf(step) }, top: boxY - (imageHeight > 0 ? imageHeight + IMAGE_GAP : 0), imageHeight });
    });
    rowTop += tallestImage + (tallestImage > 0 ? IMAGE_GAP : 0) + tallestBox + GAP_Y;
  }
  return placed;
}

/** Campos que todo elemento do Excalidraw tem; o restore do quadro completa índice e o resto. */
/** Identidade e lugar de um elemento novo. */
export interface ElementHead {
  readonly id: string;
  readonly box: FlowBox;
  readonly now: number;
}

export function sceneElement(type: string, head: ElementHead, extra: Record<string, unknown>): SceneElement {
  const { id, box, now } = head;
  const seed = Math.floor((now + id.length * 7919) % 2_000_000_000);
  return {
    id,
    type,
    ...box,
    angle: 0,
    strokeColor: STROKE,
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed,
    version: 1,
    versionNonce: seed,
    isDeleted: false,
    boundElements: null,
    updated: now,
    link: null,
    locked: false,
    ...extra
  };
}

export function textElement(head: ElementHead, text: string, extra: Record<string, unknown>): SceneElement {
  return sceneElement('text', head, {
    text,
    originalText: text,
    fontSize: 16,
    fontFamily: 5,
    textAlign: 'center',
    verticalAlign: 'middle',
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
    ...extra
  });
}

/** Texto que cabe numa linha de ~26 caracteres a 16 px. */
export function textBoxIn(container: FlowBox, text: string, fontSize: number): FlowBox {
  const lines = text.split('\n');
  const width = Math.min(container.width - 16, Math.max(...lines.map((line) => line.length)) * fontSize * 0.55);
  const height = lines.length * fontSize * 1.25;
  return { x: container.x + (container.width - width) / 2, y: container.y + (container.height - height) / 2, width, height };
}

