/**
 * A pasta aparece no explorador? Com escopo, só as pastas dele, o que está dentro delas e o caminho
 * até elas. Arquivo continua aparecendo (só se chega a ele por uma pasta visível).
 */
export function isShownInExplorer(relativePath: string, isDirectory: boolean, scope: ReadonlyArray<string> | null): boolean {
  if (!scope || !isDirectory || relativePath === '') {
    return true;
  }
  return scope.some(
    (folder) => relativePath === folder || relativePath.startsWith(`${folder}/`) || folder.startsWith(`${relativePath}/`)
  );
}
