/** Tudo que o Bento põe no quadro começa com este id; o resto é da pessoa. */
export const AGENT_PREFIX = 'bento-agent-';
/** Setas automáticas da versão 1 (não existem mais). */
const LEGACY_LINK_PREFIX = `${AGENT_PREFIX}link-`;
/** Versão atual dos elementos do Bento (1 = retângulo com texto, 2 = embeddable). */
export const BOARD_SHAPE_VERSION = 3;

/** O mínimo que a sincronização lê dos elementos que já estão no quadro. */
export interface BoardElementLike {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isDeleted: boolean;
  readonly customData?: Record<string, unknown> | undefined;
  /** Só em texto: o retângulo onde ele está escrito (rótulo da versão 1). */
  readonly containerId?: string | null;
}

export interface LegacyPosition {
  readonly x: number;
  readonly y: number;
  readonly isDeleted: boolean;
}

export interface LegacyMigration {
  /** Elementos antigos do Bento que saem do quadro. */
  readonly removeIds: ReadonlySet<string>;
  /** Onde a pessoa deixou cada cartão/rótulo antigo, para o novo nascer no mesmo lugar. */
  readonly positions: ReadonlyMap<string, LegacyPosition>;
}

export function isCurrentBentoShape(element: BoardElementLike): boolean {
  return element.type === 'rectangle' && element.customData?.['bentoCard'] === BOARD_SHAPE_VERSION;
}

function ownedByBento(element: BoardElementLike): boolean {
  return element.id.startsWith(AGENT_PREFIX) || (element.containerId ?? '').startsWith(AGENT_PREFIX);
}

/**
 * Cartões das versões 1 e 2 (retângulo com letra de mão, embeddable com ↗) e o texto nativo
 * do projeto saem; a posição x/y deles fica guardada para o cartão novo nascer no mesmo lugar.
 */
export function migrateLegacyShapes(existing: ReadonlyArray<BoardElementLike>): LegacyMigration {
  const removeIds = new Set<string>();
  const positions = new Map<string, LegacyPosition>();
  for (const element of existing) {
    if (!ownedByBento(element) || isCurrentBentoShape(element)) {
      continue;
    }
    removeIds.add(element.id);
    const carries = element.id.startsWith(AGENT_PREFIX) && !element.id.startsWith(LEGACY_LINK_PREFIX);
    if (carries) {
      positions.set(element.id, { x: element.x, y: element.y, isDeleted: element.isDeleted });
    }
  }
  return { removeIds, positions };
}
