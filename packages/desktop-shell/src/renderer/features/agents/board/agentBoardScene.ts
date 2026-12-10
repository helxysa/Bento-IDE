import { type AgentNodeDto, type AgentsOverviewDto, type AgentWorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../types';
import {
  AGENT_PREFIX,
  BOARD_SHAPE_VERSION,
  type BoardElementLike,
  isCurrentBentoShape,
  type LegacyPosition,
  migrateLegacyShapes
} from './agentBoardMigration';

export { type BoardElementLike } from './agentBoardMigration';

const PROJECT_PREFIX = `${AGENT_PREFIX}project-`;
/** Tamanho do cartão da lista da Central (`AgentNode`, `w-52`) e espaçamento entre eles. */
const CARD = { width: 208, height: 48, gapX: 16, rowGap: 40, labelOffset: 22 } as const;
const LABEL = { width: 208, height: 18 } as const;

interface ShapeBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isDeleted: boolean;
}

/**
 * Cartão ou rótulo do Bento: um retângulo nativo invisível (área de clique e de arrastar);
 * o desenho por cima é o `AgentBoardOverlay`, com o cartão da lista e a fonte do app.
 */
export interface BoardShape extends ShapeBox {
  readonly type: 'rectangle';
  readonly id: string;
  readonly angle: 0;
  readonly strokeColor: 'transparent';
  /** No tema escuro o canvas inverte cores: branco vira o fundo do quadro (some atrás do overlay). */
  readonly backgroundColor: '#ffffff';
  readonly fillStyle: 'solid';
  readonly strokeWidth: 1;
  readonly roughness: 0;
  readonly roundness: { readonly type: 3 };
  readonly customData: Record<string, unknown>;
}

export interface AgentBoardPlan {
  /** Retângulos novos ou migrados (mesmo id do antigo: substituem). */
  readonly shapes: ReadonlyArray<BoardShape>;
  /** Elementos do Bento que saem: versão antiga, aba fechada ou projeto removido. */
  readonly removeIds: ReadonlySet<string>;
}

/** O que o overlay desenha por cima de cada retângulo do Bento. */
export interface OverlayShape {
  readonly id: string;
  readonly kind: 'card' | 'label';
  /** `tabId` do cartão ou `projectId` do rótulo. */
  readonly ref: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

/** Só o workspace aberto: o quadro nunca mistura agentes de outro workspace. */
export function currentWorkspaceAgents(overview: AgentsOverviewDto | null, workspaceId: string): AgentWorkspaceDto | null {
  return overview?.workspaces.find((workspace) => workspace.workspaceId === workspaceId) ?? null;
}

/** O que muda a estrutura do quadro (abas e projetos); status, título e "há X" o overlay lê ao vivo. */
export function boardKey(workspace: AgentWorkspaceDto | null): string {
  return JSON.stringify(workspace?.projects.map((p) => [p.projectId, p.agents.map((a) => a.tabId)]) ?? null);
}

function cardId(tabId: string): string {
  return `${AGENT_PREFIX}${tabId}`;
}

function labelId(projectId: string): string {
  return `${PROJECT_PREFIX}${projectId}`;
}

function shape(id: string, at: LegacyPosition, size: { readonly width: number; readonly height: number }, data: Record<string, unknown>): BoardShape {
  return {
    type: 'rectangle',
    id,
    x: at.x,
    y: at.y,
    ...size,
    isDeleted: at.isDeleted,
    angle: 0,
    strokeColor: 'transparent',
    backgroundColor: '#ffffff',
    fillStyle: 'solid',
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: 3 },
    customData: { bentoCard: BOARD_SHAPE_VERSION, ...data }
  };
}

function cardShape(projectId: string, tabId: string, at: LegacyPosition): BoardShape {
  return shape(cardId(tabId), at, CARD, { bentoAgent: { projectId, tabId } });
}

function labelShape(projectId: string, at: LegacyPosition): BoardShape {
  return shape(labelId(projectId), at, LABEL, { bentoProject: { projectId } });
}

function visible(boxes: ReadonlyArray<ShapeBox | undefined>): ShapeBox[] {
  return boxes.filter((box): box is ShapeBox => box !== undefined && !box.isDeleted);
}

/**
 * Onde entra o próximo cartão do projeto: logo à direita do cartão mais à direita dele, no mesmo y;
 * sem cartão, embaixo do rótulo; sem rótulo, numa linha nova abaixo de tudo que o Bento já pôs.
 */
function nextSlot(project: AgentWorkspaceDto['projects'][number], boxes: ReadonlyMap<string, ShapeBox>): LegacyPosition {
  const cards = visible(project.agents.map((agent) => boxes.get(cardId(agent.tabId))));
  if (cards.length > 0) {
    const last = cards.reduce((right, card) => (card.x > right.x ? card : right));
    return { x: last.x + last.width + CARD.gapX, y: last.y, isDeleted: false };
  }
  const label = visible([boxes.get(labelId(project.projectId))])[0];
  if (label) {
    return { x: label.x, y: label.y + CARD.labelOffset, isDeleted: false };
  }
  const all = visible([...boxes.values()]);
  if (all.length === 0) {
    return { x: 0, y: CARD.labelOffset, isDeleted: false };
  }
  const bottom = Math.max(...all.map((box) => box.y + box.height));
  return { x: Math.min(...all.map((box) => box.x)), y: bottom + CARD.rowGap + CARD.labelOffset, isDeleted: false };
}

function aliveShapes(workspace: AgentWorkspaceDto): Map<string, (at: LegacyPosition) => BoardShape> {
  const alive = new Map<string, (at: LegacyPosition) => BoardShape>();
  for (const project of workspace.projects) {
    alive.set(labelId(project.projectId), (at) => labelShape(project.projectId, at));
    for (const agent of project.agents) {
      alive.set(cardId(agent.tabId), (at) => cardShape(project.projectId, agent.tabId, at));
    }
  }
  return alive;
}

/**
 * Só acrescenta, migra e tira, nunca reposiciona: toda aba ganha cartão (ativa ou não) na linha do
 * projeto; o que a pessoa moveu, redimensionou ou apagou fica como ela deixou; aba fechada some.
 */
export function planAgentBoard(workspace: AgentWorkspaceDto, existing: ReadonlyArray<BoardElementLike>): AgentBoardPlan {
  const legacy = migrateLegacyShapes(existing);
  const alive = aliveShapes(workspace);
  const boxes = new Map<string, ShapeBox>(existing.filter(isCurrentBentoShape).map((element) => [element.id, element]));
  const shapes: BoardShape[] = [];
  const put = (created: BoardShape): void => {
    shapes.push(created);
    boxes.set(created.id, created);
  };
  for (const [id, at] of legacy.positions) {
    const build = alive.get(id);
    if (build) {
      put(build(at));
    }
  }
  for (const project of workspace.projects) {
    for (const agent of project.agents.filter((item) => !boxes.has(cardId(item.tabId)))) {
      put(cardShape(project.projectId, agent.tabId, nextSlot(project, boxes)));
    }
    const first = visible(project.agents.map((agent) => boxes.get(cardId(agent.tabId))))[0];
    if (first && !boxes.has(labelId(project.projectId))) {
      put(labelShape(project.projectId, { x: first.x, y: first.y - CARD.labelOffset, isDeleted: false }));
    }
  }
  const gone = existing.filter((element) => isCurrentBentoShape(element) && !alive.has(element.id)).map((element) => element.id);
  return { shapes, removeIds: new Set([...legacy.removeIds, ...gone]) };
}

/** Elementos novos no fim (por cima); o resto do quadro fica intacto, menos o que saiu. */
export function mergeBoardElements<T extends { readonly id: string }>(existing: ReadonlyArray<T>, added: ReadonlyArray<T>, removeIds: ReadonlySet<string>): T[] {
  return [...existing.filter((element) => !removeIds.has(element.id)), ...added];
}

function refOf(data: unknown, key: 'tabId' | 'projectId'): string | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const value: unknown = (data as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : null;
}

/** Retângulos do Bento visíveis, na forma que o overlay desenha. */
export function overlayShapes(elements: ReadonlyArray<BoardElementLike & { readonly angle: number }>): OverlayShape[] {
  return elements.flatMap((element): OverlayShape[] => {
    if (element.isDeleted || !isCurrentBentoShape(element)) {
      return [];
    }
    const tabId = refOf(element.customData?.['bentoAgent'], 'tabId');
    const projectId = refOf(element.customData?.['bentoProject'], 'projectId');
    const kind = tabId ? 'card' : 'label';
    const ref = tabId ?? projectId;
    const { id, x, y, width, height, angle } = element;
    return ref ? [{ id, kind, ref, x, y, width, height, angle }] : [];
  });
}

/** Para onde o cartão leva: a mesma navegação da lista (workspace, projeto e aba). */
export function agentTargetOf(
  element: { readonly customData?: Record<string, unknown> | undefined },
  workspaceId: string
): AgentTarget | null {
  const data: unknown = element.customData?.['bentoAgent'];
  const projectId = refOf(data, 'projectId');
  const tabId = refOf(data, 'tabId');
  return projectId && tabId ? { workspaceId, projectId, tabId } : null;
}

/** O agente que o cartão mostra, procurado no workspace (null se a aba sumiu). */
export function agentOfCard(workspace: AgentWorkspaceDto | null, tabId: string): AgentNodeDto | null {
  return workspace?.projects.flatMap((project) => project.agents).find((agent) => agent.tabId === tabId) ?? null;
}
