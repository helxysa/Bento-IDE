import { type TaskTabRepository } from '../../task-tabs';
import { type AgentBoardRepository, type BoardFlowNotifier } from '../domain/AgentBoardPorts';
import { type BoardEraseRequest, markRemoved, planBoardErase } from '../domain/BoardErase';
import { type SceneElement } from '../domain/FlowBoardLayout';

export interface EraseFromBoardDeps {
  readonly tabs: TaskTabRepository;
  readonly boards: AgentBoardRepository;
  readonly notifier: BoardFlowNotifier;
  readonly now?: () => number;
}

/** Ferramenta `erase_from_board`: apaga do Quadro do workspace da aba o que foi pedido. */
export class EraseFromBoardUseCase {
  public constructor(private readonly deps: EraseFromBoardDeps) {}

  public async execute(tabId: string, request: BoardEraseRequest): Promise<{ readonly removed: ReadonlyArray<string> }> {
    const tab = await this.deps.tabs.findById(tabId);
    if (!tab) {
      throw new Error('Aba não encontrada.');
    }
    const raw = await this.deps.boards.load(tab.workspaceId);
    const scene = raw ? (JSON.parse(raw) as { readonly elements: ReadonlyArray<SceneElement> }) : null;
    const plan = planBoardErase(scene?.elements ?? [], request);
    if (scene && plan.removedIds.length > 0) {
      const elements = markRemoved(scene.elements, plan.removedIds, (this.deps.now ?? Date.now)());
      await this.deps.boards.save(tab.workspaceId, JSON.stringify({ ...scene, elements }));
      this.deps.notifier.flowAdded(tab.workspaceId, { elements: [], files: {}, removedIds: plan.removedIds });
    }
    return { removed: plan.removed };
  }
}
