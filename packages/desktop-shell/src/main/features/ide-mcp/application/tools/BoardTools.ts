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
  }
];
