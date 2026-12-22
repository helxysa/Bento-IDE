import { type WorkspaceRepository } from '../../workspaces';
import { type TaskTabRepository } from '../../task-tabs';
import { type AgentBoardRepository } from '../domain/AgentBoardPorts';
import { type BoardDigest, digestBoard } from '../domain/BoardDigest';
import { type SceneElement } from '../domain/FlowBoardLayout';

async function requireWorkspace(workspaces: WorkspaceRepository, workspaceId: string): Promise<void> {
  if (!(await workspaces.findById(workspaceId))) {
    throw new Error('Workspace não encontrado para o quadro de agentes.');
  }
}

/** Cada workspace tem o seu quadro: só abre o do workspace pedido, e só se ele existe. */
export class LoadAgentBoardUseCase {
  public constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly boards: AgentBoardRepository
  ) {}

  public async execute(workspaceId: string): Promise<string | null> {
    await requireWorkspace(this.workspaces, workspaceId);
    return this.boards.load(workspaceId);
  }
}

/** Grava o quadro no arquivo do próprio workspace; um workspace nunca escreve no de outro. */
export class SaveAgentBoardUseCase {
  public constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly boards: AgentBoardRepository
  ) {}

  public async execute(workspaceId: string, scene: string): Promise<void> {
    await requireWorkspace(this.workspaces, workspaceId);
    await this.boards.save(workspaceId, scene);
  }
}

/** Quadro resumido (só texto) do workspace, ou do workspace da aba, com filtro opcional por texto. */
export class ReadBoardDigestUseCase {
  public constructor(private readonly deps: { readonly workspaces: WorkspaceRepository; readonly boards: AgentBoardRepository; readonly tabs: TaskTabRepository }) {}

  public async forWorkspace(workspaceId: string, filter?: string): Promise<BoardDigest> {
    await requireWorkspace(this.deps.workspaces, workspaceId);
    const raw = await this.deps.boards.load(workspaceId);
    const elements = raw ? ((JSON.parse(raw) as { elements?: ReadonlyArray<SceneElement> }).elements ?? []) : [];
    return digestBoard(elements, filter);
  }

  public async forTab(tabId: string, filter?: string): Promise<BoardDigest> {
    const tab = await this.deps.tabs.findById(tabId);
    if (!tab) {
      throw new Error('Aba não encontrada.');
    }
    return this.forWorkspace(tab.workspaceId, filter);
  }
}
