import { z } from 'zod';
import { BOARD_FORMATS, parseBoardText } from '@bento/core-domain';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { asJson } from './ToolHelpers';

const boardTextSchema = z
  .object({
    text: z.string().min(1).max(8000),
    title: z.string().min(1).max(120).optional(),
    format: z.enum(BOARD_FORMATS).optional()
  })
  .strict();

/** Só o texto vem da IA: cartões, caixas, setas e posição são montados aqui (menos tokens que JSON). */
async function writeOnBoard(args: unknown, context: ToolContext): Promise<string> {
  const input = boardTextSchema.parse(args);
  const diagram = parseBoardText(input.text, input.title, input.format);
  await context.recordings.addFlow(context.tabId, diagram);
  // Resposta curta: só o que a IA precisa para saber como ficou.
  const loose = diagram.steps.every((step) => step.plain) ? 'texto sem caixa' : 'cartões';
  return asJson({ drawn: diagram.connect === false ? loose : 'fluxo', items: diagram.steps.length });
}

const readSchema = z.object({ filter: z.string().min(1).max(60).optional() }).strict();

async function readBoard(args: unknown, context: ToolContext): Promise<string> {
  const input = readSchema.parse(args);
  if (!context.recordings.readBoard) {
    throw new Error('Leitura do Quadro indisponível.');
  }
  const { summary, items, links, truncated } = await context.recordings.readBoard(context.tabId, input.filter);
  // Campo vazio não vai: cada byte aqui é token de quem lê.
  return asJson({ summary, items, ...(links.length > 0 ? { links } : {}), ...(truncated ? { truncated } : {}) });
}

export const BOARD_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'write_on_board',
    description:
      'Escreve no Quadro do workspace da aba, abaixo do que já existe. format: text (corrido) e checklist ("- [ ]", "- [x]") ' +
      'sem caixa, use em lembrete e to-do; list, note, notes (um post-it por item) em cartões; flow só se pedirem ' +
      'fluxo ("A -> B", "A -[rótulo]-> B", "Nome: detalhe"). Sem format: seta → flow, caixinha → checklist, resto → text.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        title: { type: 'string', description: 'Opcional (ou "# " na 1a linha).' },
        format: { type: 'string', enum: [...BOARD_FORMATS] }
      },
      required: ['text']
    },
    run: (args, context) => writeOnBoard(args, context)
  },
  {
    name: 'read_board',
    description:
      'Lê o Quadro do workspace da aba em texto (itens e ligações "A -> B"). filter traz só os itens que contêm o ' +
      'termo. Use em vez de abrir o arquivo do quadro.',
    inputSchema: {
      type: 'object',
      properties: { filter: { type: 'string' } }
    },
    run: (args, context) => readBoard(args, context)
  }
];
