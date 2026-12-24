import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

/** Apagar pasta de teste (`rm` recursivo) sem `maxRetries` nas opções. */
const BARE_CLEANUP = /\{\s*recursive: true(?:,\s*force: true)?\s*\}\s*\)/;
const REMOVAL = /\brm(?:Sync)?\(/;
/** No Node 22 do CI, `rmSync` ignora `maxRetries`: só o `rm` assíncrono tenta de novo. */
const SYNC_TREE_REMOVAL = /\brmSync\(.*recursive: true/;

describe('FF-75: limpeza de pasta nos testes tenta de novo', () => {
  it('tmux, shell ou git ainda gravando não derrubam o CI com ENOTEMPTY', () => {
    const violations = [path.join(REPO_ROOT, 'packages'), path.join(REPO_ROOT, 'tests')]
      .flatMap((dir) => collectFiles(dir, ['.spec.ts', '.spec.tsx'], false))
      .flatMap((file) =>
        fs
          .readFileSync(file, 'utf-8')
          .split('\n')
          .flatMap((line, at) => ((REMOVAL.test(line) && BARE_CLEANUP.test(line)) || SYNC_TREE_REMOVAL.test(line) ? [`${toRelativeRepoPath(file)}:${at + 1}`] : []))
      );
    expect(violations).toEqual([]);
  });
});
