import { z } from 'zod';
import { parseBoardText } from '@bento/core-domain';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { asJson } from './ToolHelpers';

const boardTextSchema = z
  .object({
    text: z.string().min(1).max(8000),
    title: z.string().min(1).max(120).optional()
  })
  .strict();

/** Só o texto vem da IA: caixas, setas e posição são montadas aqui (menos tokens que o fluxo em JSON). */
async function writeOnBoard(args: unknown, context: ToolContext): Promise<string> {
  const input = boardTextSchema.parse(args);
  const diagram = parseBoardText(input.text, input.title);
  const result = await context.recordings.addFlow(context.tabId, diagram);
  return asJson({ board: 'Quadro do workspace da aba', items: diagram.steps.length, elements: result.elements });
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
      'Põe uma ideia, pensamento, lista ou fluxo no Quadro (Excalidraw) do workspace da aba a partir de texto simples; ' +
      'o Bento monta caixas e setas. Formato: "# Título" na 1a linha (opcional); itens de lista viram caixas ligadas ' +
      'em ordem e item recuado sai do item de cima; "A -> B" (ou "A -[rótulo]-> B") vira seta; "Nome: detalhe" põe o ' +
      'detalhe embaixo; um parágrafo só vira uma nota. Só acrescenta abaixo do que já existe no quadro.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'O conteúdo, no formato acima.' },
        title: { type: 'string', description: 'Título (opcional; senão o "# " da 1a linha).' }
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
