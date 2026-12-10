import { diffLines } from 'diff';
import {
  type DiffLineEntry,
  type FileChangeSnapshot,
  FileDiffStat,
  type LineDiffCalculator
} from '@bento/core-domain';

function splitLogicalLines(chunkValue: string): string[] {
  if (chunkValue.length === 0) {
    return [];
  }
  const normalized = chunkValue.endsWith('\n') ? chunkValue.slice(0, -1) : chunkValue;
  return normalized.length === 0 ? [''] : normalized.split('\n');
}

/**
 * Diff real linha a linha. Fim de linha CRLF/LF não conta como mudança (um Write que regrava o
 * arquivo com outro fim de linha não pinta tudo). Espaço no fim da linha conta: é mudança de verdade.
 */
function diffSnapshot(snapshot: FileChangeSnapshot) {
  return diffLines(snapshot.beforeContent, snapshot.afterContent, { stripTrailingCr: true });
}

export class JsDiffLineCalculatorAdapter implements LineDiffCalculator {
  public computeFileStat(snapshot: FileChangeSnapshot): FileDiffStat {
    const changes = diffSnapshot(snapshot);
    let additions = 0;
    let deletions = 0;

    for (const part of changes) {
      const count = part.count ?? splitLogicalLines(part.value).length;
      if (part.added) {
        additions += count;
      } else if (part.removed) {
        deletions += count;
      }
    }

    return FileDiffStat.create({
      relativePath: snapshot.relativePath,
      additions,
      deletions,
      changeType: snapshot.changeType,
      modifiedAtMs: snapshot.modifiedAtMs,
      unreviewable: snapshot.unreviewable ?? null
    });
  }

  public computeFileLines(snapshot: FileChangeSnapshot): ReadonlyArray<DiffLineEntry> {
    const changes = diffSnapshot(snapshot);
    const entries: DiffLineEntry[] = [];
    let oldLine = 1;
    let newLine = 1;

    for (const part of changes) {
      const lines = splitLogicalLines(part.value);
      for (const content of lines) {
        if (part.added) {
          entries.push({
            kind: 'added',
            content,
            oldLineNumber: null,
            newLineNumber: newLine
          });
          newLine += 1;
        } else if (part.removed) {
          entries.push({
            kind: 'removed',
            content,
            oldLineNumber: oldLine,
            newLineNumber: null
          });
          oldLine += 1;
        } else {
          entries.push({
            kind: 'context',
            content,
            oldLineNumber: oldLine,
            newLineNumber: newLine
          });
          oldLine += 1;
          newLine += 1;
        }
      }
    }

    return entries;
  }
}
