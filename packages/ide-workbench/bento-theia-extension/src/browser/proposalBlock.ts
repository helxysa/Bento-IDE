export interface ChangedBlock {
  /** Índice (0-based) da primeira linha alterada no original. */
  readonly start: number;
  /** Quantas linhas do original serão substituídas. */
  readonly removed: number;
  /** Linhas novas que entram no lugar. */
  readonly added: readonly string[];
}

/** Trecho único que difere: tira prefixo e sufixo de linhas iguais. */
export function changedBlock(original: string, proposed: string): ChangedBlock {
  const a = original.split('\n');
  const b = proposed.split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  return { start, removed: endA - start, added: b.slice(start, endB) };
}
