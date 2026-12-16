import { type FlowDiagram, type ProjectResourcesDto } from '@bento/core-domain';
import { type IdeBridgeMethod } from './IdeBridgeMethods';

export interface IdeBridge {
  call(tabId: string, method: IdeBridgeMethod, params: unknown): Promise<unknown>;
}

/** De onde vem um arquivo fora da pasta da aba (ex.: "worktrees/FL-1 · branch fix/x"). */
export interface FileOriginGateway {
  describe(absolutePath: string, projectDirectory: string): Promise<string>;
}

/** Worktrees e containers do projeto da aba (só leitura). */
export interface ResourcesGateway {
  forTab(tabId: string): Promise<ProjectResourcesDto>;
}

/** Gravações do navegador da aba: vídeo → GIF e fluxo desenhado no Quadro do workspace. */
export interface RecordingsGateway {
  toGif(video: string, output: string, options: { readonly fps: number; readonly width: number }): Promise<{ readonly frames: number; readonly bytes: number }>;
  addFlow(tabId: string, diagram: FlowDiagram): Promise<{ readonly workspaceId: string; readonly elements: number }>;
}

/** Pastas da aba: escrever só em `workspaceDirectory`; ver também em `projectDirectory`. */
export interface TabScope {
  readonly workspaceDirectory: string;
  /** Pasta vinculada ao projeto (mãe das worktrees); igual à da aba quando não há outra. */
  readonly projectDirectory: string;
}

export interface ToolContext extends TabScope {
  readonly tabId: string;
  readonly bridge: IdeBridge;
  readonly fileOrigin: FileOriginGateway;
  readonly resources: ResourcesGateway;
  readonly recordings: RecordingsGateway;
}

export interface McpTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  run(args: unknown, context: ToolContext): Promise<string>;
}

export const NO_ARGS_SCHEMA = { type: 'object', properties: {} } as const;
