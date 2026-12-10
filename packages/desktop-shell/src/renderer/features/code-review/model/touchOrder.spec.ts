import { describe, expect, it } from 'vitest';
import { type FileDiffStatSnapshot } from '@bento/core-domain';
import { touchOrderLabels } from './touchOrder';

const file = (relativePath: string, firstTouchedAtMs: number | null, touchCount = 1): FileDiffStatSnapshot => ({
  relativePath,
  additions: 1,
  deletions: 0,
  changeType: 'modified',
  status: 'pending',
  modifiedAtMs: 0,
  unreviewable: null,
  firstTouchedAtMs,
  touchCount: firstTouchedAtMs === null ? 0 : touchCount
});

describe('número da ordem em que o Claude tocou', () => {
  it('1, 2, 3 para os tocados; desconhecidos sem número; "N vezes" só acima de 1', () => {
    expect(touchOrderLabels([file('a', 10), file('b', 20, 3), file('fora', null)])).toEqual([
      { order: 1, repeated: null },
      { order: 2, repeated: 3 },
      { order: null, repeated: null }
    ]);
  });

  it('estável: tocar de novo um arquivo não muda os números', () => {
    const before = touchOrderLabels([file('a', 10), file('b', 20)]);
    const after = touchOrderLabels([file('a', 10, 5), file('b', 20)]);
    expect(after.map((label) => label.order)).toEqual(before.map((label) => label.order));
  });
});
