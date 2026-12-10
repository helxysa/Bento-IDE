import { promises as fs } from 'node:fs';
import path from 'node:path';
import { type IdeBridge } from '../application/IdeMcpTools';
import { IdeMcpHttpServer } from './IdeMcpHttpServer';
import { McpIdentity } from './McpIdentity';

export interface IdeMcpRuntimeDeps {
  /** Pasta (privada) onde ficam o segredo, a porta e os arquivos de config por aba. */
  readonly directory: string;
  readonly bridge: IdeBridge;
  readonly resolveTab: (tabId: string) => Promise<{ workspaceDirectory: string } | null>;
}

export const MCP_SERVER_NAME = 'bento-ide';
export const BROWSER_MCP_SERVER_NAME = 'bento-browser';

/**
 * MCP oficial do Playwright (versão fixa no package.json) apontado para o navegador da aba
 * (flag --cdp-endpoint). Roda direto com `node`: sem npx, é um processo por aba em vez de três, e
 * sem consulta à rede a cada Claude aberto.
 */
export function browserMcpServer(cdpEndpoint: string) {
  const cli = path.join(path.dirname(require.resolve('@playwright/mcp/package.json')), 'cli.js');
  return { type: 'stdio', command: 'node', args: [cli, '--cdp-endpoint', cdpEndpoint] };
}

/** Sobe o servidor MCP sob demanda e gera o arquivo `--mcp-config` de cada aba. */
export class IdeMcpRuntime {
  public readonly server: IdeMcpHttpServer;
  private readonly identity: McpIdentity;

  public constructor(private readonly deps: IdeMcpRuntimeDeps) {
    this.identity = new McpIdentity(path.join(deps.directory, 'secret'));
    this.server = new IdeMcpHttpServer({
      identity: this.identity,
      bridge: deps.bridge,
      resolveTab: deps.resolveTab,
      portFile: path.join(deps.directory, 'port')
    });
  }

  /** Grava `<pasta>/<tabId>.json` (0600) e devolve o caminho; com endpoint, inclui o navegador da aba. */
  public async writeConfigForTab(tabId: string, cdpEndpoint: string | null = null): Promise<string> {
    await fs.mkdir(this.deps.directory, { recursive: true, mode: 0o700 });
    const file = path.join(this.deps.directory, `${tabId.replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
    const config = {
      mcpServers: {
        [MCP_SERVER_NAME]: {
          type: 'http',
          url: await this.server.url(),
          headers: { Authorization: `Bearer ${await this.identity.issueToken(tabId)}` }
        },
        ...(cdpEndpoint ? { [BROWSER_MCP_SERVER_NAME]: browserMcpServer(cdpEndpoint) } : {})
      }
    };
    await fs.writeFile(file, JSON.stringify(config), { mode: 0o600 });
    return file;
  }

  public stop(): Promise<void> {
    return this.server.stop();
  }
}
