import { describe, expect, it } from 'vitest';
import { FileNotInDiffSummaryError } from './CodeReviewErrors';
import { FileDiffStat } from './FileDiffStat';
import { TurnDiffSummary } from './TurnDiffSummary';

describe('TurnDiffSummary & FileDiffStat (Domínio OOP)', () => {
  it('calcula totais exatos (+X -Y e N files) para arquivos criados, editados e removidos', () => {
    const summary = TurnDiffSummary.create('turn-1', [
      FileDiffStat.create({
        relativePath: 'src/novo.ts',
        additions: 10,
        deletions: 0,
        changeType: 'created'
      }),
      FileDiffStat.create({
        relativePath: 'src/app.ts',
        additions: 3,
        deletions: 7,
        changeType: 'modified'
      }),
      FileDiffStat.create({
        relativePath: 'src/old.ts',
        additions: 0,
        deletions: 3,
        changeType: 'deleted'
      })
    ]);

    expect(summary.totalFiles).toBe(3);
    expect(summary.totalAdditions).toBe(13);
    expect(summary.totalDeletions).toBe(10);
    expect(summary.pendingCount).toBe(3);
  });

  it('ordena do arquivo alterado há mais tempo para o mais recente', () => {
    const file = (relativePath: string, modifiedAtMs: number) =>
      FileDiffStat.create({ relativePath, additions: 1, deletions: 0, changeType: 'modified', modifiedAtMs });
    const summary = TurnDiffSummary.create('t', [file('c.ts', 300), file('a.ts', 100), file('b.ts', 200)]);
    expect(summary.files.map((f) => f.relativePath)).toEqual(['a.ts', 'b.ts', 'c.ts']);
  });

  it('atualiza status accept/reject/acceptAll e rejeita arquivo inexistente', () => {
    const summary = TurnDiffSummary.create('turn-2', [
      FileDiffStat.create({
        relativePath: 'a.ts',
        additions: 2,
        deletions: 1,
        changeType: 'modified'
      }),
      FileDiffStat.create({
        relativePath: 'b.ts',
        additions: 4,
        deletions: 0,
        changeType: 'created'
      })
    ]);

    const accepted = summary.acceptFile('a.ts');
    expect(accepted.ok).toBe(true);
    expect(summary.pendingCount).toBe(1);

    const missing = summary.rejectFile('nao-existe.ts');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBeInstanceOf(FileNotInDiffSummaryError);
    }

    summary.acceptAll();
    expect(summary.pendingCount).toBe(0);
  });
});

describe('ordem em que o Claude tocou os arquivos', () => {
  const stat = (relativePath: string, modifiedAtMs: number) =>
    FileDiffStat.create({ relativePath, additions: 1, deletions: 0, changeType: 'modified', modifiedAtMs });

  it('tocados primeiro, pela primeira vez; desconhecidos no fim, por data', () => {
    const summary = TurnDiffSummary.create('s', [
      stat('fora.ts', 5),
      stat('segundo.ts', 900).withTouch({ firstTouchedAtMs: 200, count: 3 }),
      stat('antigo-fora.ts', 1),
      stat('primeiro.ts', 950).withTouch({ firstTouchedAtMs: 100, count: 1 })
    ]);
    expect(summary.files.map((file) => file.relativePath)).toEqual([
      'primeiro.ts',
      'segundo.ts',
      'antigo-fora.ts',
      'fora.ts'
    ]);
    const snapshot = summary.toSnapshot();
    expect(snapshot.files[1]).toMatchObject({ firstTouchedAtMs: 200, touchCount: 3 });
    expect(snapshot.files[3]).toMatchObject({ firstTouchedAtMs: null, touchCount: 0 });
  });

  it('a soma do cabeçalho bate com a lista', () => {
    const summary = TurnDiffSummary.create('s', [
      FileDiffStat.create({ relativePath: 'a', additions: 20, deletions: 5, changeType: 'modified' }),
      FileDiffStat.create({ relativePath: 'b', additions: 0, deletions: 0, changeType: 'modified', unreviewable: 'binary' })
    ]);
    const snapshot = summary.toSnapshot();
    expect(snapshot.totalFiles).toBe(snapshot.files.length);
    expect(snapshot.totalAdditions).toBe(snapshot.files.reduce((sum, file) => sum + file.additions, 0));
    expect(snapshot.totalDeletions).toBe(snapshot.files.reduce((sum, file) => sum + file.deletions, 0));
  });
});
