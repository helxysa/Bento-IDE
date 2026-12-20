import { promises as fs } from 'node:fs';
import { z } from 'zod';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { listDiagnostics } from './ReadTools';
import { asJson, MAX_FILE_BYTES, relativeOrNull, resolveExistingFile } from './ToolHelpers';

const showDiffSchema = z.object({
  path: z.string().min(1).max(4096),
  new_content: z.string().max(MAX_FILE_BYTES)
});
const editsSchema = z.object({
  path: z.string().min(1).max(4096),
  edits: z
    .array(z.object({ old_text: z.string().min(1), new_text: z.string() }))
    .min(1)
    .max(50)
});
const startResultSchema = z.object({ id: z.string().min(1) });
const statusSchema = z.object({
  status: z.enum(['pending', 'applied', 'rejected']),
  reason: z.string().optional()
});
const checkSchema = z.object({ edit_id: z.string().min(1).max(100) });
/** Quanto cada chamada espera pela pessoa; abaixo dos limites de tempo dos clientes MCP. */
const WAIT_MS = 25_000;
/** Tempo para o editor reanalisar o arquivo gravado antes de ler os problemas dele. */
const SETTLE_MS = 1200;
const MAX_PROBLEMS = 20;
/** Arquivo de cada edição pendente: ao aprovar, a resposta já leva os problemas dele. */
const pendingPaths = new Map<string, string>();

function countOccurrences(text: string, needle: string): number {
  let count = 0;
  for (let index = text.indexOf(needle); index !== -1; index = text.indexOf(needle, index + needle.length)) {
    count += 1;
  }
  return count;
}

/** Cada trecho antigo precisa aparecer exatamente uma vez, como na ferramenta Edit do Claude Code. */
export function applyTextEdits(original: string, edits: ReadonlyArray<{ old_text: string; new_text: string }>): string {
  return edits.reduce((current, edit, index) => {
    const occurrences = countOccurrences(current, edit.old_text);
    if (occurrences !== 1) {
      throw new Error(
        occurrences === 0
          ? `Edição ${index + 1}: trecho não encontrado.`
          : `Edição ${index + 1}: trecho aparece ${occurrences} vezes; use mais contexto.`
      );
    }
    return current.replace(edit.old_text, () => edit.new_text);
  }, original);
}

async function showDiff(input: z.infer<typeof showDiffSchema>, context: ToolContext): Promise<string> {
  const absolutePath = await resolveExistingFile(context, input.path);
  await context.bridge.call(context.tabId, 'showDiff', { absolutePath, proposedContent: input.new_content });
  return asJson({ shown: relativeOrNull(context, absolutePath) });
}

async function applyEdit(input: z.infer<typeof editsSchema>, context: ToolContext): Promise<string> {
  const absolutePath = await resolveExistingFile(context, input.path);
  const original = await fs.readFile(absolutePath, 'utf-8');
  const proposed = applyTextEdits(original, input.edits);
  if (proposed === original) {
    return asJson({ applied: false, reason: 'A edição não altera o arquivo.' });
  }
  // O IDE mostra a mudança no editor e só grava se a pessoa aprovar; nada é escrito aqui.
  const started = startResultSchema.parse(
    await context.bridge.call(context.tabId, 'startEdit', { absolutePath, original, proposed })
  );
  pendingPaths.set(started.id, absolutePath);
  return awaitEdit(started.id, context);
}

/** Erros e avisos do arquivo depois da edição (poupa uma chamada a get_diagnostics). */
async function problemsAfterEdit(context: ToolContext, absolutePath: string | undefined, settleMs: number) {
  const relative = absolutePath ? relativeOrNull(context, absolutePath) : null;
  if (!relative) {
    return [];
  }
  await new Promise((resolve) => setTimeout(resolve, settleMs));
  const problems = await listDiagnostics(context, relative).catch(() => []);
  return problems
    .filter((item) => item.severity === 'error' || item.severity === 'warning')
    .slice(0, MAX_PROBLEMS)
    .map(({ severity, message, line, column }) => ({ severity, message, line, column }));
}

async function awaitEdit(id: string, context: ToolContext): Promise<string> {
  const raw = await context.bridge.call(context.tabId, 'awaitEdit', { id, waitMs: WAIT_MS });
  const status = statusSchema.parse(raw);
  if (status.status === 'pending') {
    return asJson({
      pending: true,
      edit_id: id,
      message: 'Aguardando a pessoa aprovar no editor. Chame check_edit com este edit_id para continuar esperando.'
    });
  }
  const absolutePath = pendingPaths.get(id);
  pendingPaths.delete(id);
  if (status.status !== 'applied') {
    return asJson({ applied: false, reason: status.reason });
  }
  return asJson({ applied: true, problems: await problemsAfterEdit(context, absolutePath, context.settleMs ?? SETTLE_MS) });
}

export const EDIT_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'show_diff',
    description:
      'Mostra no editor do arquivo (linhas em vermelho e verde) a mudança proposta, só para visualizar. Não altera o arquivo; para propor uma edição use apply_edit.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Arquivo existente dentro da pasta da aba.' },
        new_content: { type: 'string', description: 'Conteúdo completo proposto para o arquivo.' }
      },
      required: ['path', 'new_content']
    },
    run: (args, context) => showDiff(showDiffSchema.parse(args), context)
  },
  {
    name: 'apply_edit',
    description:
      'Propõe edições num arquivo existente. A mudança aparece no próprio editor, com ✓/✕ para a pessoa aprovar; só grava se ela aprovar. ' +
      'Aprovada, a resposta já traz os erros e avisos do arquivo (problems), sem precisar de get_diagnostics. ' +
      'Se responder pending, chame check_edit com o edit_id até ter o resultado; não repita a edição.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Arquivo existente dentro da pasta da aba.' },
        edits: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              old_text: { type: 'string', description: 'Trecho atual; deve aparecer exatamente uma vez.' },
              new_text: { type: 'string', description: 'Texto que o substitui.' }
            },
            required: ['old_text', 'new_text']
          }
        }
      },
      required: ['path', 'edits']
    },
    run: (args, context) => applyEdit(editsSchema.parse(args), context)
  },
  {
    name: 'check_edit',
    description: 'Continua esperando a aprovação de uma edição proposta por apply_edit que ficou pending.',
    inputSchema: {
      type: 'object',
      properties: { edit_id: { type: 'string', description: 'O edit_id devolvido por apply_edit.' } },
      required: ['edit_id']
    },
    run: (args, context) => awaitEdit(checkSchema.parse(args).edit_id, context)
  }
];
