import { type WorkspaceRepository } from '../../workspaces';
import { type AgentBoardRepository } from '../domain/AgentBoardPorts';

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
