import { type FileChangeType } from '@bento/core-domain';

export interface PorcelainEntry {
  /** Dois caracteres do `git status`: índice e worktree (`??` = não rastreado). */
  readonly statusCode: string;
  readonly relativePath: string;
}

/**
 * Lê `git status --porcelain=v1 -z`. Com `-z` o git não põe aspas nem escapa caminhos (acentos,
 * espaços): sem isso `relatório.ts` vinha como `"relat\303\263rio.ts"` e o arquivo saía sem diff.
 * Renomeado/copiado traz o caminho de origem no campo seguinte, que é pulado.
 */
export function parsePorcelainZ(stdout: string): PorcelainEntry[] {
  const fields = stdout.split('\0');
  const entries: PorcelainEntry[] = [];
  for (let index = 0; index < fields.length; index += 1) {
    const field = fields[index] ?? '';
    if (field.length < 4) {
      continue;
    }
    const statusCode = field.slice(0, 2);
    if (statusCode.startsWith('R') || statusCode.startsWith('C')) {
      index += 1;
    }
    entries.push({ statusCode, relativePath: field.slice(3) });
  }
  return entries;
}

/**
 * Pendente de revisão = mudou no worktree (ou não é rastreado). Só no índice = já aceito (✓ é
 * `git add`), então sai da lista até mudar de novo.
 */
export function isPendingReview(entry: PorcelainEntry): boolean {
  const worktreeFlag = entry.statusCode[1];
  return entry.statusCode === '??' || (worktreeFlag !== undefined && worktreeFlag !== ' ');
}

export function changeTypeOf(entry: PorcelainEntry): FileChangeType {
  if (entry.statusCode === '??' || entry.statusCode[0] === 'A') {
    return 'created';
  }
  return entry.statusCode[1] === 'D' ? 'deleted' : 'modified';
}
