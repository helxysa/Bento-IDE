import path from 'node:path';
import { BrowserToolTap, FlowRecorder, FlowRunner, FlowStore } from '../features/browser-flows';
import { probeLocalUrl, ToolUsageLog } from '../features/ide-mcp';
import { resolveNodeRuntime, toUnpackedPath } from '../shared/nodeRuntime';

interface TabBrowsers {
  ensure(tabId: string): Promise<string>;
  navigate(tabId: string, url: string): Promise<unknown>;
}

/** Pacote resolvido a partir do `@playwright/mcp` (fora do `app.asar`). */
function fromBrowserMcp(specifier: string): string {
  return toUnpackedPath(require.resolve(specifier, { paths: [path.dirname(require.resolve('@playwright/mcp/package.json'))] }));
}

export interface BrowserFlowsDeps {
  /** Pasta do MCP (0700): script do executor e medição do bento-browser. */
  readonly directory: string;
  /** O navegador nasce depois do MCP (lê a porta que o MCP guardou): é procurado na hora da chamada. */
  readonly registry: () => TabBrowsers | null;
  readonly showBrowser: (tabId: string) => Promise<unknown>;
}

/**
 * Ferramentas do bento-ide que mexem no navegador da aba: abrir o app local e os fluxos (o hook mede e
 * captura cada passo; `save_flow`/`run_saved_flow` guardam e repetem).
 */
export function buildBrowserFlows(deps: BrowserFlowsDeps) {
  const endpointFor = async (tabId: string): Promise<string> => {
    const registry = deps.registry();
    if (!registry) {
      throw new Error('O navegador da aba ainda não subiu.');
    }
    const endpoint = await registry.ensure(tabId);
    await deps.showBrowser(tabId);
    return endpoint;
  };
  const localApp = {
    open: async (tabId: string, url: string) => {
      const status = await probeLocalUrl(url);
      const registry = deps.registry();
      if (status !== null && registry) {
        await registry.navigate(tabId, url);
        await deps.showBrowser(tabId);
      }
      return { reachable: status !== null, status };
    }
  };
  const recorder = new FlowRecorder();
  const tap = new BrowserToolTap(recorder, new ToolUsageLog(path.join(deps.directory, 'browser-usage.json')));
  const runner = new FlowRunner({
    runtimeDirectory: deps.directory,
    // O mesmo Playwright que o MCP do navegador usa.
    playwrightCorePath: fromBrowserMcp('playwright-core'),
    playwrightTestPath: fromBrowserMcp('playwright/test'),
    node: resolveNodeRuntime()
  });
  const flows = new FlowStore({ recorder, runner, endpointFor });
  return { browserHooks: (tabId: string, body: unknown) => tap.handle(tabId, body), flows, localApp };
}
