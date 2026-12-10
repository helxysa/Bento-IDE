import { type IdeBridgeMethod } from './IdeBridgeMethods';

export interface IdeBridge {
  call(tabId: string, method: IdeBridgeMethod, params: unknown): Promise<unknown>;
}

export interface ToolContext {
  readonly tabId: string;
  readonly workspaceDirectory: string;
  readonly bridge: IdeBridge;
}

export interface McpTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  run(args: unknown, context: ToolContext): Promise<string>;
}

export const NO_ARGS_SCHEMA = { type: 'object', properties: {} } as const;
