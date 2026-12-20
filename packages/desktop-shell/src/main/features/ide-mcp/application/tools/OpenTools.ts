import { promises as fs } from 'node:fs';
import path from 'node:path';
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
  description:
    'Caminho do arquivo: relativo à pasta da aba ou absoluto. Pode estar fora da aba se estiver dentro da pasta ' +
    'vinculada ao projeto (outra worktree, raiz); aí a resposta diz de onde ele vem.'
};
const OPEN_PROPERTIES = {
  path: PATH_PROPERTY,
  line: { type: 'integer', minimum: 1, description: 'Linha (começa em 1).' },
  column: { type: 'integer', minimum: 1, description: 'Coluna (começa em 1).' }
};

interface Located {
  readonly absolutePath: string;
  /** Relativo à aba; fora dela, relativo à pasta vinculada. */
  readonly shown: string;
  /** Só para arquivo fora da pasta da aba. */
  readonly origin: string | null;
}

async function locate(input: string, context: ToolContext): Promise<Located> {
  const absolutePath = await resolveExistingFile(context, input, 'view');
  const relative = relativeOrNull(context, absolutePath);
  if (relative !== null) {
    return { absolutePath, shown: relative, origin: null };
  }
  const project = await fs.realpath(context.projectDirectory).catch(() => context.projectDirectory);
  const origin = await context.fileOrigin.describe(absolutePath, project);
  return { absolutePath, shown: path.relative(project, absolutePath), origin };
}

async function openFile(input: z.infer<typeof openSchema>, context: ToolContext): Promise<string> {
  const file = await locate(input.path, context);
  await context.bridge.call(context.tabId, 'openFile', {
    absolutePath: file.absolutePath,
    line: input.line ?? 1,
    column: input.column ?? 1,
    origin: file.origin
  });
  const where = input.line ? `${file.shown}:${input.line}` : file.shown;
  return file.origin ? `Aberto ${where} (fora da pasta da aba: ${file.origin})` : `Aberto ${where}`;
}

/** Fora da aba o arquivo não está na árvore: responde de onde ele vem em vez de mexer nela. */
async function revealFile(input: z.infer<typeof pathOnlySchema>, context: ToolContext): Promise<string> {
  const file = await locate(input.path, context);
  if (file.origin) {
    return asJson({ revealed: null, outsideTab: file.shown, origin: file.origin });
  }
  await context.bridge.call(context.tabId, 'revealFile', { absolutePath: file.absolutePath });
  return asJson({ revealed: file.shown });
}

export const OPEN_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'open_file',
    description:
      'Abre um arquivo no editor do IDE, opcionalmente numa linha e coluna. PDF e imagem (png, jpg, gif, webp, svg) abrem no visualizador. Aceita arquivos da pasta vinculada ao projeto fora da aba (só para ver).',
    inputSchema: { type: 'object', properties: OPEN_PROPERTIES, required: ['path'] },
    run: (args, context) => openFile(openSchema.parse(args), context)
  },
  {
    name: 'open_file_at_line',
    description: 'Abre um arquivo no editor do IDE e leva o cursor até a linha indicada (mesmas pastas que open_file).',
    inputSchema: { type: 'object', properties: OPEN_PROPERTIES, required: ['path', 'line'] },
    run: (args, context) => openFile(openAtLineSchema.parse(args), context)
  },
  {
    name: 'reveal_file',
    description: 'Destaca um arquivo da pasta da aba na árvore de arquivos do IDE, sem abri-lo. Fora da aba, só diz de onde ele vem.',
    inputSchema: { type: 'object', properties: { path: PATH_PROPERTY }, required: ['path'] },
    run: (args, context) => revealFile(pathOnlySchema.parse(args), context)
  }
];
