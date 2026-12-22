import {
  ListAgentsOverviewUseCase,
  LoadAgentBoardUseCase,
  ReadBoardDigestUseCase,
  SaveAgentBoardUseCase,
  type TaskTabRepository,
  type WorkspaceRepository
} from '@bento/core-domain';
import { AgentsIpcController, JsonFileAgentBoardRepository, TmuxAgentProbe } from '../features/agents';
import { resolveEnvOrConfigFile } from './bentoPaths';

export interface AgentsWiringDeps {
  readonly workspaceRepo: WorkspaceRepository;
  readonly taskTabRepo: TaskTabRepository;
  readonly tmuxSocketPath: string;
}

/** Central de Agentes: sessões do Claude CLI por workspace (estado real do tmux) e o quadro de cada workspace. */
export function buildAgents(deps: AgentsWiringDeps): AgentsIpcController {
  // Um `.excalidraw` por workspace em ~/.config/bento/agent-boards (ou BENTO_AGENT_BOARDS_DIR).
  const boards = new JsonFileAgentBoardRepository(resolveEnvOrConfigFile('BENTO_AGENT_BOARDS_DIR', 'agent-boards'));
  return new AgentsIpcController(
    new ListAgentsOverviewUseCase(
      deps.workspaceRepo,
      deps.taskTabRepo,
      new TmuxAgentProbe(deps.tmuxSocketPath)
    ),
    {
      load: new LoadAgentBoardUseCase(deps.workspaceRepo, boards),
      save: new SaveAgentBoardUseCase(deps.workspaceRepo, boards),
      digest: new ReadBoardDigestUseCase({ workspaces: deps.workspaceRepo, boards, tabs: deps.taskTabRepo })
    }
  );
}
