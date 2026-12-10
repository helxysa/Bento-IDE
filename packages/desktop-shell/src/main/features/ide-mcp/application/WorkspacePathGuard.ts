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

/**
 * Resolve `input` (absoluto ou relativo) e só aceita o resultado se ficar dentro de `root`,
 * mesmo depois de seguir links simbólicos. Nunca devolve caminho fora da pasta da aba.
 */
export async function resolveInsideWorkspace(root: string, input: string): Promise<string> {
  if (input.length === 0 || input.includes('\0')) {
    throw new PathOutsideWorkspaceError();
  }
  const realRoot = await fs.realpath(root);
  const resolved = await realpathOfExistingPart(path.resolve(realRoot, input));
  if (!isInside(realRoot, resolved)) {
    throw new PathOutsideWorkspaceError();
  }
  return resolved;
}

/** Caminho relativo à pasta da aba, ou null se o arquivo está fora dela. */
export function toWorkspaceRelative(root: string, absolutePath: string): string | null {
  return isInside(root, absolutePath) ? path.relative(root, absolutePath) || '.' : null;
}
