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
  const result = await context.recordings.addFlow(context.tabId, diagram);
  const drawn = diagram.connect === false ? 'cartões sem setas' : 'caixas ligadas por setas';
  return asJson({ board: 'Quadro do workspace da aba', drawn, items: diagram.steps.length, elements: result.elements });
}

const readSchema = z.object({ filter: z.string().min(1).max(60).optional() }).strict();

async function readBoard(args: unknown, context: ToolContext): Promise<string> {
  const input = readSchema.parse(args);
  if (!context.recordings.readBoard) {
    throw new Error('Leitura do Quadro indisponível.');
  }
  return asJson(await context.recordings.readBoard(context.tabId, input.filter));
}

export const BOARD_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'write_on_board',
    description:
      'Põe texto no Quadro (Excalidraw) do workspace da aba na forma que o pedido pede; o Bento desenha. "# Título" ' +
      'na 1a linha (opcional). format: checklist ("- [ ] a fazer", "- [x] feito"; vira um cartão com ☐/☑), list (um ' +
      'cartão com a lista, recuo vira subitem), notes (um post-it por item ou parágrafo), note (um cartão com o texto ' +
      'todo), flow (SÓ quando pedirem fluxo/fluxograma/diagrama: itens viram caixas ligadas em ordem, item recuado ' +
      'sai do de cima, "A -> B" ou "A -[rótulo]-> B" vira seta, "Nome: detalhe" põe o detalhe embaixo). Sem format ' +
      '(auto): seta → flow, caixinha → checklist, linha única → note, só itens → list, parágrafos → notes. Só ' +
      'acrescenta abaixo do que já existe no quadro.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'O conteúdo, no formato acima.' },
        title: { type: 'string', description: 'Título (opcional; senão o "# " da 1a linha).' },
        format: { type: 'string', enum: [...BOARD_FORMATS], description: 'Forma do desenho (padrão auto).' }
      },
      required: ['text']
    },
    run: (args, context) => writeOnBoard(args, context)
  },
  {
    name: 'read_board',
    description:
      'Lê o Quadro do workspace da aba só em texto, sem posição nem estilo: { summary, items (em ordem de leitura), ' +
      'links ("A -> B"), truncated }. filter (opcional) traz só os itens que contêm o texto (sem acento/maiúscula), ' +
      'como as tags de lembrete do workspace. Prefira a abrir o arquivo do quadro.',
    inputSchema: {
      type: 'object',
      properties: { filter: { type: 'string', description: 'Texto a procurar nos itens (opcional).' } }
    },
    run: (args, context) => readBoard(args, context)
  }
];
