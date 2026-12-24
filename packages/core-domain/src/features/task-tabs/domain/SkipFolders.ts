/** Pasta que a worktree não baixou (sparse checkout), com o tamanho que ela teria no disco. */
export interface SkippedFolder {
  /** Relativa à pasta vinculada (na pasta mãe, com o repositório na frente). */
  readonly path: string;
  readonly bytes: number;
}

/** Até 10 pastas por pedido: é para as pesadas, não para montar a worktree a dedo. */
export const MAX_SKIP_FOLDERS = 10;

/** Caminho relativo limpo (`./a/b/` → `a/b`); fora da pasta, raiz ou `.git` é recusado. */
export function normalizeSkipFolder(raw: string): string {
  const clean = raw.trim().replace(/^\.\/+/, '').replace(/\/+$/, '').replace(/\/{2,}/g, '/');
  const parts = clean.split('/');
  // Curinga ou `!`/`#` virariam padrão do sparse checkout: só nome literal.
  if (/[*?[\]\\!#]/.test(clean) || clean.length === 0 || clean.startsWith('/') || parts.some((part) => part === '..' || part === '.' || part === '.git' || part === '')) {
    throw new Error(`Pasta inválida para não baixar: "${raw}". Use um caminho relativo à pasta do projeto.`);
  }
  return clean;
}

/**
 * Pasta mãe: cada pasta vai para o repositório que a contém (`app/src/libs` → repositório `app`, pasta
 * `src/libs`). Pasta fora dos repositórios do pedido é recusada, nunca ignorada.
 */
export function skipFoldersByRepository(
  folders: ReadonlyArray<string>,
  repositoryPaths: ReadonlyArray<string>
): ReadonlyMap<string, ReadonlyArray<string>> {
  if (folders.length > MAX_SKIP_FOLDERS) {
    throw new Error(`No máximo ${MAX_SKIP_FOLDERS} pastas para não baixar.`);
  }
  const routed = new Map<string, string[]>();
  for (const folder of folders.map(normalizeSkipFolder)) {
    const repository = repositoryPaths.find((repo) => folder.startsWith(`${repo.replace(/\/+$/, '')}/`));
    if (!repository) {
      throw new Error(`"${folder}" não está dentro de um dos repositórios pedidos (${repositoryPaths.join(', ')}).`);
    }
    routed.set(repository, [...(routed.get(repository) ?? []), folder.slice(repository.replace(/\/+$/, '').length + 1)]);
  }
  return routed;
}
