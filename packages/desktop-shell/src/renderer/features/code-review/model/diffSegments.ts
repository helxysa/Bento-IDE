import { type DiffLineEntry } from '@bento/core-domain';

/** Linhas iguais mostradas em volta de cada trecho alterado. */
export const DIFF_CONTEXT_LINES = 3;

/** Trecho de linhas a desenhar ([from, to) nos índices de `lines`) ou contexto recolhido. */
export type DiffSegment =
  | { readonly kind: 'rows'; readonly from: number; readonly to: number }
  | { readonly kind: 'gap'; readonly from: number; readonly to: number };

/**
 * Divide o diff do arquivo inteiro em trechos: toda linha alterada sempre aparece, com até
 * `context` linhas iguais em volta; o resto do contexto vira "N linhas sem mudança" (expansível).
 * Nada de corte por quantidade: o que some é só contexto igual, nunca mudança.
 */
export function buildDiffSegments(lines: ReadonlyArray<DiffLineEntry>, context = DIFF_CONTEXT_LINES): DiffSegment[] {
  const visible = lines.map(() => false);
  lines.forEach((line, index) => {
    if (line.kind !== 'context') {
      for (let near = Math.max(0, index - context); near <= Math.min(lines.length - 1, index + context); near += 1) {
        visible[near] = true;
      }
    }
  });
  const segments: DiffSegment[] = [];
  let start = 0;
  for (let index = 1; index <= lines.length; index += 1) {
    if (index === lines.length || visible[index] !== visible[start]) {
      segments.push({ kind: visible[start] ? 'rows' : 'gap', from: start, to: index });
      start = index;
    }
  }
  return segments;
}

/** O arquivo mudou no disco mas o diff linha a linha não tem mudança (ex.: só fim de linha). */
export function hasNoRealChange(lines: ReadonlyArray<DiffLineEntry>): boolean {
  return lines.every((line) => line.kind === 'context');
}
