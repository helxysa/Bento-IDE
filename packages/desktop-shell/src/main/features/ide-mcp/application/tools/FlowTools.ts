import { z } from 'zod';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { asJson } from './ToolHelpers';

const NAME = z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/, 'Use letras minúsculas, números e hífen (ex.: login-admin).');
const CHECK_TEXT = z.string().min(1).max(300);
const checkSchema = z.union([
  z.object({ url_contains: CHECK_TEXT }).strict(),
  z.object({ text_visible: CHECK_TEXT }).strict(),
  z.object({ text_hidden: CHECK_TEXT }).strict()
]);
const saveSchema = z
  .object({ name: NAME, drop: z.array(z.number().int().min(1)).max(200).optional(), preview: z.boolean().optional(), checks: z.array(checkSchema).max(5).optional() })
  .strict();
const runSchema = z.object({ name: NAME.optional() }).strict();
const PREVIEW_CHARS = 120;

function flowsOf(context: ToolContext) {
  if (!context.flows) {
    throw new Error('O navegador da aba está desligado em Ferramentas.');
  }
  return context.flows;
}

async function saveFlow(args: unknown, context: ToolContext): Promise<string> {
  const input = saveSchema.parse(args);
  const flows = flowsOf(context);
  if (input.preview) {
    const steps = flows.preview(context.tabId).map((step, index) => `${index + 1}. ${step.tool}: ${step.code.split('\n')[0]?.slice(0, PREVIEW_CHARS)}`);
    return asJson({ steps });
  }
  const request = { workspaceDirectory: context.workspaceDirectory, name: input.name, drop: input.drop ?? [], checks: input.checks ?? [] };
  return asJson(await flows.save(context.tabId, request));
}

async function runSavedFlow(args: unknown, context: ToolContext): Promise<string> {
  const input = runSchema.parse(args);
  const flows = flowsOf(context);
  if (!input.name) {
    return asJson({ flows: await flows.list(context.workspaceDirectory) });
  }
  return asJson(await flows.run(context.tabId, context.workspaceDirectory, input.name));
}

export const FLOW_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'save_flow',
    description:
      'Salva como script os passos feitos no bento-browser desde o último save_flow (o Bento já captura o código ' +
      'Playwright de cada ação; não reenvie código). preview: true lista os passos numerados sem salvar; drop tira ' +
      'passos errados pelo número. checks grava asserções finais (url_contains, text_visible, text_hidden): sem elas, ' +
      'o ok de run_saved_flow só quer dizer que nada deu erro. Fica em .bento/fluxos/<name>.flow.js; run_saved_flow repete sem gastar tokens.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Nome curto: minúsculas, números e hífen (ex.: login-admin).' },
        drop: { type: 'array', items: { type: 'integer' }, description: 'Números dos passos a descartar (opcional).' },
        preview: { type: 'boolean', description: 'Só lista os passos gravados, sem salvar.' },
        checks: {
          type: 'array',
          description: 'Asserções do resultado final (até 5), ex.: [{ "url_contains": "/painel" }, { "text_visible": "Bem-vinda" }].',
          items: { type: 'object', properties: { url_contains: { type: 'string' }, text_visible: { type: 'string' }, text_hidden: { type: 'string' } } }
        }
      },
      required: ['name']
    },
    run: (args, context) => saveFlow(args, context)
  },
  {
    name: 'run_saved_flow',
    description:
      'Repete um fluxo salvo no navegador da aba, sem IA no meio, e devolve só ok ou o passo que falhou, com o erro ' +
      'e um print. Use para verificar de novo um fluxo já explorado (login, cadastro...) em vez de navegar passo a ' +
      'passo; se falhar, conserte só aquele passo. Sem name, lista os fluxos salvos.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } } },
    run: (args, context) => runSavedFlow(args, context)
  }
];
