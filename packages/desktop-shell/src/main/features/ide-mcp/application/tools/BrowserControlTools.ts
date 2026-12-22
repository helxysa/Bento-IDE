import { z } from 'zod';
import { type BrowserHereOutcome, type ScrollRequest } from '../PageTypes';
import { type McpTool, NO_ARGS_SCHEMA, type ToolContext } from '../ToolTypes';
import { pageOf } from './PageTools';
import { asJson } from './ToolHelpers';

const scrollSchema = z
  .object({
    to: z.enum(['top', 'bottom']).optional(),
    pixels: z.number().int().min(-100_000).max(100_000).optional(),
    text: z.string().min(1).max(200).optional()
  })
  .strict()
  .refine((input) => [input.to, input.pixels, input.text].filter((value) => value !== undefined).length === 1, 'Dê só um: to, pixels ou text.');

function toScroll(input: z.infer<typeof scrollSchema>): ScrollRequest {
  if (input.to) {
    return { to: input.to };
  }
  return input.text !== undefined ? { text: input.text } : { pixels: input.pixels ?? 0 };
}

/** O que está fora do lugar: bento-browser ligado em outro navegador, desligado ou em sessão de fundo. */
export function browserHereWarnings(here: BrowserHereOutcome): string[] {
  const warnings: string[] = [];
  const others = here.mcpPorts.filter((port) => port !== here.port);
  if (others.length > 0) {
    warnings.push(`O bento-browser desta sessão chama outro navegador (porta ${others.join(', ')}), não o desta aba (${here.port}). Reabra o Claude da aba (↺).`);
  } else if (here.mcpPorts.length === 0) {
    warnings.push('Nenhum bento-browser ligado a este Claude: rode /mcp para religar ou reabra o Claude da aba (↺).');
  }
  if (here.backgroundPorts.length > 0) {
    warnings.push(`Sessões em segundo plano do Claude usam bento-browser (porta ${here.backgroundPorts.join(', ')}) e podem mexer no navegador de outra aba. Reabra (↺) as abas abertas antes desta versão do Bento.`);
  }
  return warnings;
}

async function browserHere(context: ToolContext): Promise<string> {
  const here = await pageOf(context).here(context.tabId);
  const warnings = browserHereWarnings(here);
  return asJson({ ok: warnings.length === 0, port: here.port, url: here.url, pages: here.pages, mcpPorts: here.mcpPorts, warnings });
}

export const BROWSER_CONTROL_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'browser_here',
    description:
      'Traz o navegador desta aba: sobe se estiver parado, mostra a aba Navegador e diz a porta, a página e se o ' +
      'bento-browser desta sessão está ligado nele mesmo (ok: false com o motivo quando aponta para outra aba ou ' +
      'worktree). Use antes de navegar se o bento-browser falhar ou mostrar uma página que não é a esperada.',
    inputSchema: NO_ARGS_SCHEMA,
    run: (_args, context) => browserHere(context)
  },
  {
    name: 'close_browser',
    description: 'Fecha o navegador desta aba (o Chromium; o login fica no perfil). Ele volta sozinho no próximo uso do bento-browser.',
    inputSchema: NO_ARGS_SCHEMA,
    run: async (_args, context) => {
      await pageOf(context).close(context.tabId);
      return asJson({ closed: true });
    }
  },
  {
    name: 'scroll_page',
    description:
      'Rola a aba ativa do navegador sem snapshot: to (top/bottom), pixels (negativo sobe) ou text (até o texto). ' +
      'Se o documento não rola (app de página única), rola o maior bloco que rola. Devolve { scrollY, scrollHeight, atBottom, container, found }.',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', enum: ['top', 'bottom'] },
        pixels: { type: 'integer', description: 'Quanto rolar; negativo sobe.' },
        text: { type: 'string', description: 'Rola até o primeiro elemento com esse texto.' }
      }
    },
    run: async (args, context) => asJson(await pageOf(context).scroll(context.tabId, toScroll(scrollSchema.parse(args))))
  }
];
