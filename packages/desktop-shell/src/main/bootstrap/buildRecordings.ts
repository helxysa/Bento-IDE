import { randomBytes } from 'node:crypto';
import { AddFlowToBoardUseCase, type TaskTabRepository } from '@bento/core-domain';
import { JsonFileAgentBoardRepository } from '../features/agents';
import { type RecordingsGateway } from '../features/ide-mcp';
import { FfmpegGifAdapter, FfmpegVideoProbeAdapter, type VideoFacts } from '../features/recordings';
import { AGENTS_IPC_CHANNELS } from '../../shared/contracts/agents-ipc';
import { resolveEnvOrConfigFile } from './bentoPaths';

export interface RecordingsWiringDeps {
  readonly taskTabRepo: TaskTabRepository;
  /** Manda o fluxo novo para a janela (o Quadro aberto junta sem recarregar). */
  readonly sendToHost: (channel: string, payload: unknown) => void;
}

/** Ferramentas de gravação do MCP do IDE: vídeo conferido → GIF e fluxo desenhado no Quadro do workspace. */
export function buildRecordings(deps: RecordingsWiringDeps): RecordingsGateway & { inspectVideo(video: string): Promise<VideoFacts> } {
  const gif = new FfmpegGifAdapter();
  const videoProbe = new FfmpegVideoProbeAdapter();
  const addFlow = new AddFlowToBoardUseCase({
    tabs: deps.taskTabRepo,
    // Mesmo arquivo do quadro que a Central de Agentes abre (`buildAgents`).
    boards: new JsonFileAgentBoardRepository(resolveEnvOrConfigFile('BENTO_AGENT_BOARDS_DIR', 'agent-boards')),
    notifier: { flowAdded: (workspaceId, patch) => deps.sendToHost(AGENTS_IPC_CHANNELS.FLOW_ADDED, { workspaceId, ...patch }) },
    newId: () => randomBytes(12).toString('base64url')
  });
  return {
    toGif: (video, output, options) => gif.fromVideo(video, output, options),
    inspectVideo: (video) => videoProbe.inspect(video),
    addFlow: (tabId, diagram) => addFlow.execute(tabId, diagram)
  };
}
