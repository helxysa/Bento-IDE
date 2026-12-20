import { z } from 'zod';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { asJson } from './ToolHelpers';

const openSchema = z
  .object({
    port: z.number().int().min(1).max(65535),
    path: z.string().max(2000).regex(/^\/[^\s]*$/).optional()
  })
  .strict();

/** Sempre localhost: a ferramenta não abre endereço de fora da máquina. */
export function localAppUrl(port: number, path = '/'): string {
  return `http://localhost:${port}${path}`;
}

async function openLocalApp(args: unknown, context: ToolContext): Promise<string> {
  const input = openSchema.parse(args);
  if (!context.localApp) {
    throw new Error('O navegador da aba está desligado em Ferramentas.');
  }
  const url = localAppUrl(input.port, input.path);
  const result = await context.localApp.open(context.tabId, url);
  return asJson(
    result.reachable
      ? { opened: url, status: result.status }
      : { opened: null, message: `Nada responde em ${url}. Suba o servidor (ou confira a porta) e chame de novo.` }
  );
}

export const LOCAL_APP_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'open_local_app',
    description:
      'Abre o app local (localhost:porta) no navegador da aba, que a pessoa vê na aba Navegador. Numa chamada só: ' +
      'confere se o servidor responde e, se sim, abre a página; se não, avisa sem abrir. Use antes do bento-browser ' +
      'para começar um teste, em vez de curl + navigate.',
    inputSchema: {
      type: 'object',
      properties: {
        port: { type: 'integer', minimum: 1, maximum: 65535 },
        path: { type: 'string', description: 'Caminho na app, começando com / (opcional).' }
      },
      required: ['port']
    },
    run: (args, context) => openLocalApp(args, context)
  }
];
