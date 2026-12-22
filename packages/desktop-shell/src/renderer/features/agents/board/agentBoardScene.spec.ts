import { describe, expect, it } from 'vitest';
import { type AgentNodeDto, type AgentsOverviewDto, type AgentWorkspaceDto } from '@bento/core-domain';
import {
  agentOfCard,
  agentTargetOf,
  boardKey,
  type BoardElementLike,
  currentWorkspaceAgents,
  mergeBoardElements,
  overlayShapes,
  planAgentBoard
} from './agentBoardScene';

function agent(tabId: string, tabIndex: number, status: AgentNodeDto['status'] = 'active'): AgentNodeDto {
  return {
    tabId,
    tabIndex,
    tabTitle: `aba-${tabIndex}`,
    branchName: tabIndex === 1 ? null : `feat-${tabIndex}`,
    isRootTab: tabIndex === 1,
    title: `Sessão ${tabId}`,
    conversation: null,
    status,
    lastActivityAt: '2026-12-09T10:00:00.000Z'
  };
}

function workspace(id: string, agents: AgentNodeDto[], other: AgentNodeDto[] = []): AgentWorkspaceDto {
  return {
    workspaceId: id,
    workspaceName: id.toUpperCase(), color: null, reminders: [],
    projects: [
      { projectId: `${id}-api`, projectName: 'api', agents },
      { projectId: `${id}-web`, projectName: 'web', agents: other }
    ]
  };
}

type Element = BoardElementLike & { readonly angle: number };

function element(id: string, isDeleted = false, at: Partial<Element> = {}): Element {
  return { id, type: 'rectangle', x: 0, y: 0, width: 10, height: 10, angle: 0, isDeleted, ...at };
}

/** Faz o que o hook faz: aplica o plano sobre a cena (o restore só completa campos). */
function sync(ws: AgentWorkspaceDto, scene: ReadonlyArray<Element>): Element[] {
  const plan = planAgentBoard(ws, scene);
  return mergeBoardElements<Element>(scene, plan.shapes, plan.removeIds);
}

function at(scene: ReadonlyArray<Element>, id: string): [number, number] | undefined {
  const found = scene.find((item) => item.id === id);
  return found ? [found.x, found.y] : undefined;
}

/** Reabrir o quadro: a cena volta do JSON salvo. */
function reopen(scene: ReadonlyArray<Element>): Element[] {
  return JSON.parse(JSON.stringify(scene)) as Element[];
}

describe('quadro de agentes: escopo do workspace', () => {
  const overview: AgentsOverviewDto = {
    generatedAt: '2026-12-09T10:00:00.000Z',
    workspaces: [workspace('boss', [agent('b1', 1)]), workspace('bento', [agent('x1', 1)])]
  };

  it('pega só o workspace pedido e nunca outro', () => {
    expect(currentWorkspaceAgents(overview, 'boss')?.projects[0]?.agents.map((a) => a.tabId)).toEqual(['b1']);
    expect(currentWorkspaceAgents(overview, 'bento')?.projects[0]?.agents.map((a) => a.tabId)).toEqual(['x1']);
    expect(currentWorkspaceAgents(overview, 'outro')).toBeNull();
    expect(currentWorkspaceAgents(null, 'boss')).toBeNull();
  });

  it('a chave muda com aba nova ou fechada, não com status, título nem "há X"', () => {
    const base = workspace('boss', [agent('b1', 1)]);
    const later = workspace('boss', [{ ...agent('b1', 1, 'inactive'), title: 'Outro', lastActivityAt: null }]);
    expect(boardKey(later)).toBe(boardKey(base));
    expect(boardKey(workspace('boss', [agent('b1', 1), agent('b2', 2)]))).not.toBe(boardKey(base));
  });

  it('cartão acha o agente vivo do workspace', () => {
    const ws = workspace('boss', [agent('a', 1)], [agent('w', 1)]);
    expect(agentOfCard(ws, 'w')?.title).toBe('Sessão w');
    expect(agentOfCard(ws, 'sumiu')).toBeNull();
    expect(agentOfCard(null, 'a')).toBeNull();
  });
});

describe('quadro de agentes: toda aba aparece, na linha do projeto', () => {
  it('quadro vazio: toda aba ganha cartão (ativa ou não), uma linha por projeto, rótulo em cima', () => {
    const scene = sync(workspace('boss', [agent('a', 1), agent('b', 2, 'inactive')], [agent('w', 1)]), []);
    expect(scene.map((item) => [item.id, item.x, item.y])).toEqual([
      ['bento-agent-a', 0, 22],
      ['bento-agent-b', 224, 22],
      ['bento-agent-project-boss-api', 0, 0],
      ['bento-agent-w', 0, 132],
      ['bento-agent-project-boss-web', 0, 110]
    ]);
    expect(scene[0]).toMatchObject({ type: 'rectangle', width: 208, height: 48, strokeColor: 'transparent', customData: { bentoCard: 3 } });
    expect(scene[0]).not.toHaveProperty('link');
  });

  it('aba nova com o quadro aberto entra logo à direita do último cartão do projeto, mesmo y', () => {
    const open = sync(workspace('boss', [agent('a', 1), agent('b', 2)]), [
      element('bento-agent-a', false, { x: 312, y: 1316, width: 208, height: 48 }),
      element('bento-agent-b', false, { x: 612, y: 1316, width: 208, height: 48 }),
      element('bento-agent-project-boss-api', false, { x: 314, y: 1294, width: 208, height: 18 })
    ].map((item) => ({ ...item, customData: { bentoCard: 3 } })));
    const withNew = sync(workspace('boss', [agent('a', 1), agent('b', 2), agent('c', 3, 'inactive')]), open);
    expect(at(withNew, 'bento-agent-c')).toEqual([612 + 208 + 16, 1316]);
    expect(at(withNew, 'bento-agent-a')).toEqual([312, 1316]);
  });

  it('várias abas em sequência ficam lado a lado: mesmo y, espaçamento constante', () => {
    let scene = sync(workspace('boss', [agent('a', 1)]), []);
    const tabs = [agent('a', 1)];
    for (const index of [2, 3, 4, 5]) {
      tabs.push(agent(`t${index}`, index));
      scene = sync(workspace('boss', [...tabs]), scene);
    }
    const cards = tabs.map((tab) => at(scene, `bento-agent-${tab.tabId}`));
    expect(cards).toEqual([[0, 22], [224, 22], [448, 22], [672, 22], [896, 22]]);
  });

  it('aba nova depois de reabrir o quadro também entra na linha do projeto', () => {
    const first = sync(workspace('boss', [agent('a', 1)]), []);
    const moved = first.map((item) => (item.id === 'bento-agent-a' ? { ...item, x: 900, y: 1300 } : item));
    const reopened = sync(workspace('boss', [agent('a', 1), agent('b', 2)]), reopen(moved));
    expect(at(reopened, 'bento-agent-a')).toEqual([900, 1300]);
    expect(at(reopened, 'bento-agent-b')).toEqual([900 + 224, 1300]);
  });

  it('cartão que a pessoa moveu não é tocado; o novo vai à direita do mais à direita', () => {
    const scene = sync(workspace('boss', [agent('a', 1), agent('b', 2)]), []);
    const moved = scene.map((item) => (item.id === 'bento-agent-a' ? { ...item, x: 50, y: 400 } : item));
    const plan = planAgentBoard(workspace('boss', [agent('a', 1), agent('b', 2), agent('c', 3)]), moved);
    expect(plan.shapes.map((item) => [item.id, item.x, item.y])).toEqual([['bento-agent-c', 448, 22]]);
    expect([...plan.removeIds]).toEqual([]);
  });

  it('projeto sem linha ganha uma nova abaixo das existentes', () => {
    const scene = sync(workspace('boss', [agent('a', 1)]), [
      { ...element('bento-agent-a', false, { x: 300, y: 1316, width: 208, height: 48 }), customData: { bentoCard: 3 } }
    ]);
    const next = sync(workspace('boss', [agent('a', 1)], [agent('w', 1)]), scene);
    expect(at(next, 'bento-agent-w')).toEqual([300, 1316 + 48 + 40 + 22]);
    expect(at(next, 'bento-agent-project-boss-web')).toEqual([300, 1316 + 48 + 40]);
  });

  it('cartão ou rótulo apagado pela pessoa não volta; aba fechada e projeto removido saem', () => {
    const scene = sync(workspace('boss', [agent('a', 1), agent('b', 2)]), []);
    const erased = scene.map((item) => (item.id === 'bento-agent-b' || item.id.includes('project') ? { ...item, isDeleted: true } : item));
    expect(planAgentBoard(workspace('boss', [agent('a', 1), agent('b', 2)]), erased).shapes).toEqual([]);
    const closed = planAgentBoard(workspace('outro', []), [...scene, element('nota-da-pessoa')]);
    expect([...closed.removeIds].sort()).toEqual(['bento-agent-a', 'bento-agent-b', 'bento-agent-project-boss-api']);
  });

  it('mescla mantém tudo da pessoa, tira o que saiu e põe o novo por cima', () => {
    const merged = mergeBoardElements([element('nota'), element('bento-agent-fechada'), element('apagado', true)], [element('bento-agent-novo')], new Set(['bento-agent-fechada']));
    expect(merged.map((item) => item.id)).toEqual(['nota', 'apagado', 'bento-agent-novo']);
  });
});

describe('quadro de agentes: overlay e navegação', () => {
  it('overlay desenha só cartões e rótulos atuais e visíveis', () => {
    const scene = sync(workspace('boss', [agent('a', 1), agent('b', 2)]), []);
    const shapes = overlayShapes([...scene.map((item) => (item.id === 'bento-agent-b' ? { ...item, isDeleted: true } : item)), element('nota')]);
    expect(shapes.map((item) => [item.kind, item.ref, item.x, item.y])).toEqual([
      ['card', 'a', 0, 22],
      ['label', 'boss-api', 0, 0]
    ]);
  });

  it('só cartões do Bento navegam, para a aba certa', () => {
    const [card] = planAgentBoard(workspace('boss', [agent('a', 1)]), []).shapes;
    expect(agentTargetOf(card ?? {}, 'boss')).toEqual({ workspaceId: 'boss', projectId: 'boss-api', tabId: 'a' });
    expect(agentTargetOf({ customData: { bentoProject: { projectId: 'p' } } }, 'w')).toBeNull();
    expect(agentTargetOf({}, 'w')).toBeNull();
  });
});
