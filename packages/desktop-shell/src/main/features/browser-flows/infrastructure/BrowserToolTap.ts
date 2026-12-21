import { z } from 'zod';
import { type FlowRecorder } from './FlowRecorder';
import { extractPlaywrightCode } from './PlaywrightCode';

const BROWSER_TOOL_PREFIX = 'mcp__bento-browser__';

const hookSchema = z
  .object({
    hook_event_name: z.literal('PostToolUse'),
    tool_name: z.string().startsWith(BROWSER_TOOL_PREFIX).max(200),
    tool_response: z.unknown()
  })
  .passthrough();

export interface ToolSizeLog {
  record(tabId: string, name: string, bytes?: number): void;
}

/**
 * Hook depois de cada ferramenta do bento-browser: conta o tamanho da resposta (para medir o que
 * pesa) e guarda o código Playwright do passo para `save_flow`. Nada da página fica guardado.
 */
export class BrowserToolTap {
  public constructor(
    private readonly recorder: FlowRecorder,
    private readonly usage: ToolSizeLog
  ) {}

  public handle(tabId: string, raw: unknown): void {
    const parsed = hookSchema.safeParse(raw);
    if (!parsed.success) {
      return;
    }
    const tool = parsed.data.tool_name.slice(BROWSER_TOOL_PREFIX.length);
    this.usage.record(tabId, tool, JSON.stringify(parsed.data.tool_response ?? null).length);
    for (const code of extractPlaywrightCode(parsed.data.tool_response)) {
      this.recorder.append(tabId, { tool, code });
    }
  }
}
