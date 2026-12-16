import { type TaskTabRepository } from '../../task-tabs';
import { type AgentBoardRepository, type BoardFlowNotifier } from '../domain/AgentBoardPorts';
import { type FlowDiagram, type SceneElement } from '../domain/FlowBoardLayout';
import { buildFlowPatch } from '../domain/FlowBoardScene';

export interface AddFlowToBoardDeps {
  readonly tabs: TaskTabRepository;
  readonly boards: AgentBoardRepository;
  readonly notifier: BoardFlowNotifier;
  readonly newId: () => string;
  readonly now?: () => number;
}

interface StoredScene {
  readonly type: 'excalidraw';
  readonly elements: ReadonlyArray<SceneElement>;
  readonly files?: Readonly<Record<string, unknown>>;
  readonly [key: string]: unknown;
}

const EMPTY_SCENE: StoredScene = { type: 'excalidraw', version: 2, source: 'bento', elements: [], appState: {}, files: {} };

/**
 * Ferramenta `draw_flow_on_board`: desenha um fluxo (passos e setas) no Quadro do workspace da aba,
 * abaixo do que já existe. Só acrescenta: nenhum elemento do quadro é mudado ou apagado.
 */
export class AddFlowToBoardUseCase {
  public constructor(private readonly deps: AddFlowToBoardDeps) {}

  public async execute(tabId: string, diagram: FlowDiagram): Promise<{ readonly workspaceId: string; readonly elements: number }> {
    const tab = await this.deps.tabs.findById(tabId);
    if (!tab) {
      throw new Error('Aba não encontrada.');
    }
    const raw = await this.deps.boards.load(tab.workspaceId);
    const scene = raw ? (JSON.parse(raw) as StoredScene) : EMPTY_SCENE;
    const patch = buildFlowPatch(diagram, { existing: scene.elements, newId: this.deps.newId, now: (this.deps.now ?? Date.now)() });
    const next: StoredScene = { ...scene, elements: [...scene.elements, ...patch.elements], files: { ...(scene.files ?? {}), ...patch.files } };
    await this.deps.boards.save(tab.workspaceId, JSON.stringify(next));
    this.deps.notifier.flowAdded(tab.workspaceId, patch);
    return { workspaceId: tab.workspaceId, elements: patch.elements.length };
  }
}
