import { promises as fs } from 'node:fs';
import path from 'node:path';

export class PathOutsideWorkspaceError extends Error {
  public constructor() {
    super('Caminho fora da pasta de trabalho da aba.');
  }
}

async function realpathOfExistingPart(target: string): Promise<string> {
  let current = target;
  const rest: string[] = [];
  for (;;) {
    try {
      const real = await fs.realpath(current);
      return path.join(real, ...rest.reverse());
    } catch {
      const parent = path.dirname(current);
      if (parent === current) {
        return target;
      }
      rest.push(path.basename(current));
      current = parent;
    }
  }
}

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

async function resolveInside(roots: ReadonlyArray<string>, base: string, input: string): Promise<string> {
  if (input.length === 0 || input.includes('\0')) {
    throw new PathOutsideWorkspaceError();
  }
  const realRoots = await Promise.all(roots.map((root) => fs.realpath(root).catch(() => null)));
  const resolved = await realpathOfExistingPart(path.resolve(await fs.realpath(base), input));
  if (!realRoots.some((root) => root !== null && isInside(root, resolved))) {
    throw new PathOutsideWorkspaceError();
  }
  return resolved;
}

/**
 * Resolve `input` (absoluto ou relativo) e só aceita o resultado se ficar dentro de `root`,
 * mesmo depois de seguir links simbólicos. Nunca devolve caminho fora da pasta da aba.
 */
export async function resolveInsideWorkspace(root: string, input: string): Promise<string> {
  return resolveInside([root], root, input);
}

/**
 * Só para ver (abrir, destacar): relativo parte da pasta da aba, mas aceita também a pasta
 * vinculada ao projeto (worktrees vizinhas, raiz). Fora dela, recusa como antes.
 */
export async function resolveForViewing(tabRoot: string, projectRoot: string, input: string): Promise<string> {
  return resolveInside([tabRoot, projectRoot], tabRoot, input);
}

/** Caminho relativo à pasta da aba, ou null se o arquivo está fora dela. */
export function toWorkspaceRelative(root: string, absolutePath: string): string | null {
  return isInside(root, absolutePath) ? path.relative(root, absolutePath) || '.' : null;
}
