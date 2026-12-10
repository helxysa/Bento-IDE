/**
 * Pontuação de busca compartilhada (menor = melhor; null = sem correspondência).
 * Camadas: igual > começa com > contém > subsequência ("cc" casa "catalog_contract").
 */
function isSubsequence(needle: string, haystack: string): boolean {
  let position = 0;
  for (const char of haystack) {
    if (char === needle[position]) {
      position += 1;
      if (position === needle.length) {
        return true;
      }
    }
  }
  return needle.length === 0;
}

export function scoreText(query: string, text: string): number | null {
  const needle = query.toLowerCase();
  const haystack = text.toLowerCase();
  if (needle.length === 0) {
    return 0;
  }
  if (haystack === needle) {
    return 0;
  }
  if (haystack.startsWith(needle)) {
    return 1;
  }
  const index = haystack.indexOf(needle);
  if (index >= 0) {
    return 2 + Math.min(index, 50) / 100;
  }
  return isSubsequence(needle, haystack) ? 5 : null;
}

export function basenameOf(relativePath: string): string {
  const trimmed = relativePath.endsWith('/') ? relativePath.slice(0, -1) : relativePath;
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

export function dirnameOf(relativePath: string): string {
  const trimmed = relativePath.endsWith('/') ? relativePath.slice(0, -1) : relativePath;
  const slash = trimmed.lastIndexOf('/');
  return slash === -1 ? '' : trimmed.slice(0, slash);
}

/** Pontua um caminho: nome do arquivo pesa mais que o caminho completo. */
export function scorePath(query: string, relativePath: string): number | null {
  const byName = scoreText(query, basenameOf(relativePath));
  const byPath = scoreText(query, relativePath);
  const candidates = [byName, byPath === null ? null : byPath + 3].filter(
    (value): value is number => value !== null
  );
  return candidates.length === 0 ? null : Math.min(...candidates);
}
