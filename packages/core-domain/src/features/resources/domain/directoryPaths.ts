function trimSlash(directory: string): string {
  return directory.length > 1 ? directory.replace(/\/+$/, '') : directory;
}

export function sameDirectory(left: string, right: string): boolean {
  return trimSlash(left) === trimSlash(right);
}

export function isInsideDirectory(child: string, parent: string): boolean {
  const [inner, outer] = [trimSlash(child), trimSlash(parent)];
  return inner === outer || inner.startsWith(`${outer}/`);
}

export function parentOf(directory: string): string {
  const clean = trimSlash(directory);
  return clean.slice(0, Math.max(clean.lastIndexOf('/'), 1));
}

/** Caminho relativo à pasta vinculada ("." para ela mesma); fora dela, o caminho inteiro. */
export function relativeLabel(directory: string, projectRoot: string): string {
  const [inner, root] = [trimSlash(directory), trimSlash(projectRoot)];
  if (inner === root) {
    return '.';
  }
  return isInsideDirectory(inner, root) ? inner.slice(root.length + 1) : inner;
}
