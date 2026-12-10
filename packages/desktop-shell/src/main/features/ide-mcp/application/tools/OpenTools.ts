import { z } from 'zod';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { asJson, relativeOrNull, resolveExistingFile } from './ToolHelpers';

const openSchema = z.object({
  path: z.string().min(1).max(4096),
  line: z.number().int().min(1).optional(),
  column: z.number().int().min(1).optional()
});
const openAtLineSchema = openSchema.extend({ line: z.number().int().min(1) });
const pathOnlySchema = z.object({ path: z.string().min(1).max(4096) });

const PATH_PROPERTY = {
  type: 'string',
  description: 'Caminho do arquivo, relativo à pasta da aba ou absoluto dentro dela.'
};
const OPEN_PROPERTIES = {
  path: PATH_PROPERTY,
  line: { type: 'integer', minimum: 1, description: 'Linha (começa em 1).' },
  column: { type: 'integer', minimum: 1, description: 'Coluna (começa em 1).' }
};

async function openFile(input: z.infer<typeof openSchema>, context: ToolContext): Promise<string> {
  const absolutePath = await resolveExistingFile(context, input.path);
  await context.bridge.call(context.tabId, 'openFile', {
    absolutePath,
    line: input.line ?? 1,
    column: input.column ?? 1
  });
  const relative = relativeOrNull(context, absolutePath) ?? input.path;
  return input.line ? `Aberto ${relative}:${input.line}` : `Aberto ${relative}`;
}

async function revealFile(input: z.infer<typeof pathOnlySchema>, context: ToolContext): Promise<string> {
  const absolutePath = await resolveExistingFile(context, input.path);
  await context.bridge.call(context.tabId, 'revealFile', { absolutePath });
  return asJson({ revealed: relativeOrNull(context, absolutePath) });
}

export const OPEN_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'open_file',
    description: 'Abre um arquivo do projeto no editor do IDE, opcionalmente numa linha e coluna.',
    inputSchema: { type: 'object', properties: OPEN_PROPERTIES, required: ['path'] },
    run: (args, context) => openFile(openSchema.parse(args), context)
  },
  {
    name: 'open_file_at_line',
    description: 'Abre um arquivo do projeto no editor do IDE e leva o cursor até a linha indicada.',
    inputSchema: { type: 'object', properties: OPEN_PROPERTIES, required: ['path', 'line'] },
    run: (args, context) => openFile(openAtLineSchema.parse(args), context)
  },
  {
    name: 'reveal_file',
    description: 'Destaca um arquivo do projeto na árvore de arquivos do IDE, sem abri-lo.',
    inputSchema: { type: 'object', properties: { path: PATH_PROPERTY }, required: ['path'] },
    run: (args, context) => revealFile(pathOnlySchema.parse(args), context)
  }
];
