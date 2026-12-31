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

/** Lê `git cat-file --batch` em latin1: o conteúdo de cada pedido, na ordem; null = o git não tem. */
export function parseCatFileBatch(output: string, requests: number): Array<string | null> {
  let at = 0;
  return Array.from({ length: requests }, () => {
    const end = output.indexOf('\n', at);
    const [, type, size] = (end < 0 ? null : /^[0-9a-f]+ (\w+) (\d+)$/.exec(output.slice(at, end))) ?? [];
    if (size === undefined) {
      at = end < 0 ? at : end + 1;
      return null;
    }
    const start = end + 1;
    at = start + Number(size) + 1;
    // Submódulo responde com um commit.
    return type === 'blob' ? Buffer.from(output.slice(start, at - 1), 'latin1').toString('utf-8') : null;
  });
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
