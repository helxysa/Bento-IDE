import { describe, expect, it } from 'vitest';
import { type AgentNodeDto, type AgentWorkspaceDto } from '@bento/core-domain';
import { type BoardElementLike, migrateLegacyShapes } from './agentBoardMigration';
import { mergeBoardElements, overlayShapes, planAgentBoard } from './agentBoardScene';

type Element = BoardElementLike & { readonly angle: number; readonly text?: string; readonly link?: string | null };

function legacy(id: string, type: string, x: number, y: number, extra: Partial<Element> = {}): Element {
  return { id, type, x, y, width: 220, height: 64, angle: 0, isDeleted: false, ...extra };
}

function agent(tabId: string, tabIndex: number): AgentNodeDto {
  return { tabId, tabIndex, tabTitle: `Aba ${tabIndex}`, branchName: null, isRootTab: tabIndex === 1, title: `Sessão ${tabId}`, conversation: null, status: 'active', lastActivityAt: null };
}

/** O quadro dela de verdade (boss2.0): dois retângulos v1 com texto e o embeddable v2 da Aba 3. */
const herScene: Element[] = [
  legacy('bento-agent-tab1', 'rectangle', 312, 1316, { boundElements: null } as Partial<Element>),
  legacy('txt-r4nd0m', 'text', 322, 1330, { containerId: 'bento-agent-tab1', text: 'Mudança em arquivo .ts' }),
  legacy('bento-agent-tab2', 'rectangle', 612, 1316),
  legacy('txt-0ther', 'text', 622, 1330, { containerId: 'bento-agent-tab2', text: 'Teste de conversa casual' }),
  legacy('bento-agent-project-boss', 'text', 314, 1236, { text: 'boss2.0' }),
  legacy('bento-agent-tab3', 'embeddable', 903, 1327, { link: 'bento-agente://tab3' }),
  legacy('bento-agent-link-tab1-tab2', 'arrow', 520, 1340),
  legacy('desenho-dela', 'ellipse', 40, 40)
];

const boss: AgentWorkspaceDto = {
  workspaceId: 'ws',
  workspaceName: 'BOSS', color: null, reminders: [],
  projects: [{ projectId: 'boss', projectName: 'boss2.0', agents: [agent('tab1', 1), agent('tab2', 2), agent('tab3', 3)] }]
};

describe('migração dos cartões antigos (v1 retângulo, v2 embeddable)', () => {
  it('tira cartões, textos presos, setas e rótulo antigos; guarda a posição; não toca no desenho dela', () => {
    const migration = migrateLegacyShapes(herScene);
    expect([...migration.removeIds].sort()).toEqual(
      ['bento-agent-link-tab1-tab2', 'bento-agent-project-boss', 'bento-agent-tab1', 'bento-agent-tab2', 'bento-agent-tab3', 'txt-0ther', 'txt-r4nd0m'].sort()
    );
    expect(migration.positions.get('bento-agent-tab3')).toEqual({ x: 903, y: 1327, isDeleted: false });
    expect(migration.positions.has('bento-agent-link-tab1-tab2')).toBe(false);
  });

  it('recria no estilo novo, no mesmo x/y que ela deixou, sem link (sem ↗) e sem texto à mão', () => {
    const plan = planAgentBoard(boss, herScene);
    const scene = mergeBoardElements<Element>(herScene, plan.shapes, plan.removeIds);
    expect(scene.map((item) => [item.id, item.type, item.x, item.y])).toEqual([
      ['desenho-dela', 'ellipse', 40, 40],
      ['bento-agent-tab1', 'rectangle', 312, 1316],
      ['bento-agent-tab2', 'rectangle', 612, 1316],
      ['bento-agent-project-boss', 'rectangle', 314, 1236],
      ['bento-agent-tab3', 'rectangle', 903, 1327]
    ]);
    expect(scene.some((item) => item.type === 'text' || 'link' in item)).toBe(false);
    expect(overlayShapes(scene).map((item) => item.kind)).toEqual(['card', 'card', 'label', 'card']);
  });

  it('migração roda uma vez só: na cena já migrada não há nada a fazer', () => {
    const plan = planAgentBoard(boss, herScene);
    const scene = mergeBoardElements<Element>(herScene, plan.shapes, plan.removeIds);
    const again = planAgentBoard(boss, scene);
    expect(again.shapes).toEqual([]);
    expect(again.removeIds.size).toBe(0);
  });

  it('cartão antigo que ela apagou continua apagado; o de aba fechada só sai', () => {
    const scene = [legacy('bento-agent-tab1', 'rectangle', 1, 2, { isDeleted: true }), legacy('bento-agent-fechada', 'embeddable', 5, 5)];
    const plan = planAgentBoard(boss, scene);
    expect(plan.shapes.find((item) => item.id === 'bento-agent-tab1')).toMatchObject({ x: 1, y: 2, isDeleted: true });
    expect(plan.shapes.some((item) => item.id === 'bento-agent-fechada')).toBe(false);
    expect(plan.removeIds.has('bento-agent-fechada')).toBe(true);
  });
});
