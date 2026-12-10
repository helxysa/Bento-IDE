import { describe, expect, it } from 'vitest';
import { type DiffLineEntry } from '@bento/core-domain';
import { buildDiffSegments, hasNoRealChange } from './diffSegments';

function fileWithChangeAt(total: number, changedLine: number): DiffLineEntry[] {
  const lines: DiffLineEntry[] = [];
  for (let line = 1; line <= total; line += 1) {
    if (line === changedLine) {
      lines.push({ kind: 'removed', content: `linha ${line}`, oldLineNumber: line, newLineNumber: null });
      lines.push({ kind: 'added', content: 'novo', oldLineNumber: null, newLineNumber: line });
    } else {
      lines.push({ kind: 'context', content: `linha ${line}`, oldLineNumber: line, newLineNumber: line });
    }
  }
  return lines;
}

const rowsOf = (lines: DiffLineEntry[]) =>
  buildDiffSegments(lines).flatMap((segment) => (segment.kind === 'rows' ? lines.slice(segment.from, segment.to) : []));

describe('trechos do diff (hunks abertos, contexto recolhido)', () => {
  it('arquivo de 2257 linhas com mudança na 2240: a mudança aparece (antes ficava depois do corte de 1500)', () => {
    const lines = fileWithChangeAt(2257, 2240);
    const segments = buildDiffSegments(lines);
    expect(segments[0]).toEqual({ kind: 'gap', from: 0, to: 2236 });
    const shown = rowsOf(lines);
    expect(shown.filter((line) => line.kind !== 'context').map((line) => line.content)).toEqual(['linha 2240', 'novo']);
    expect(shown).toHaveLength(3 + 2 + 3);
  });

  it('toda linha alterada aparece, mesmo em arquivo novo enorme (sem corte de mudança)', () => {
    const lines: DiffLineEntry[] = Array.from({ length: 5000 }, (_, index) => ({
      kind: 'added',
      content: `l${index}`,
      oldLineNumber: null,
      newLineNumber: index + 1
    }));
    expect(rowsOf(lines)).toHaveLength(5000);
  });

  it('dois trechos perto viram um só; longe ficam separados por contexto recolhido', () => {
    const lines = fileWithChangeAt(40, 10);
    lines[30] = { kind: 'added', content: 'x', oldLineNumber: null, newLineNumber: 30 };
    expect(buildDiffSegments(lines).map((segment) => segment.kind)).toEqual(['gap', 'rows', 'gap', 'rows', 'gap']);
  });

  it('sem mudança real (Write idêntico ou só fim de linha): tudo recolhido e marcado', () => {
    const lines = fileWithChangeAt(10, 0);
    expect(hasNoRealChange(lines)).toBe(true);
    expect(buildDiffSegments(lines)).toEqual([{ kind: 'gap', from: 0, to: 10 }]);
    expect(buildDiffSegments([])).toEqual([]);
  });
});
