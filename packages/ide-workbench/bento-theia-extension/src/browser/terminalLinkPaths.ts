/** Tira `./`, `../` iniciais e barras finais; recusa caminhos absolutos ou com `..`. */
export function normalizeRelativeTerm(raw: string): string | undefined {
  const term = raw.replace(/^(\.+[\\/])+/, '').replace(/\/+$/, '');
  if (!term || term.startsWith('/') || term.startsWith('~') || term.split('/').includes('..')) {
    return undefined;
  }
  return term;
}

/** Dado o caminho de um arquivo, devolve a pasta que termina em `term`, se houver. */
export function directoryEndingWith(filePath: string, term: string): string | undefined {
  const marker = `/${term}/`;
  const index = filePath.lastIndexOf(marker);
  return index < 0 ? undefined : filePath.slice(0, index + marker.length - 1);
}
