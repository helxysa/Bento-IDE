import { promises as fs } from 'node:fs';
import {
  resolveForViewing,
  resolveInsideWorkspace,
  toWorkspaceRelative
} from '../WorkspacePathGuard';
import { type ToolContext } from '../ToolTypes';

export const MAX_FILE_BYTES = 1_000_000;

/** `view`: só abrir/destacar, aceita a pasta vinculada inteira; `edit` (padrão): só a pasta da aba. */
export async function resolveExistingFile(context: ToolContext, input: string, access: 'edit' | 'view' = 'edit'): Promise<string> {
  const absolutePath =
    access === 'view'
      ? await resolveForViewing(context.workspaceDirectory, context.projectDirectory, input, async () => (await context.outsideFiles?.worktreesOf(context.projectDirectory)) ?? [])
      : await resolveInsideWorkspace(context.workspaceDirectory, input);
  const stat = await fs.stat(absolutePath).catch(() => null);
  if (!stat?.isFile()) {
    throw new Error('Arquivo não encontrado.');
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new Error('Arquivo grande demais (limite de 1 MB).');
  }
  return absolutePath;
}

/** Caminho relativo à aba; arquivos de fora da pasta nunca aparecem nas respostas. */
export function relativeOrNull(context: ToolContext, absolutePath: string): string | null {
  return toWorkspaceRelative(context.workspaceDirectory, absolutePath);
}

export function asJson(value: unknown): string {
  return JSON.stringify(value);
}
