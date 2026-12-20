import fs from 'node:fs/promises';
import path from 'node:path';
import { type ExistingWorktree, type ExistingWorktreeFinder } from '@bento/core-domain';
import { runGit } from './gitRepoQueries';

/** Pastas e branches do `git worktree list --porcelain` (a primeira é a raiz). */
export function parseWorktreeList(output: string): ExistingWorktree[] {
  return output
    .split('\n\n')
    .map((block) => block.split('\n'))
    .flatMap((lines) => {
      const directory = lines.find((line) => line.startsWith('worktree '))?.slice('worktree '.length);
      const branch = lines.find((line) => line.startsWith('branch refs/heads/'))?.slice('branch refs/heads/'.length) ?? null;
      return directory ? [{ directory, branchName: branch }] : [];
    });
}

/** Confere no Git que a pasta é uma worktree do projeto (nunca a raiz) antes de abrir uma aba nela. */
export class GitExistingWorktreeFinder implements ExistingWorktreeFinder {
  public constructor(private readonly gitBinary: string = 'git') {}

  public async find(projectRootPath: string, directory: string): Promise<ExistingWorktree | null> {
    const [root, wanted] = await Promise.all([realpath(projectRootPath), realpath(directory)]);
    const listing = await runGit(this.gitBinary, projectRootPath, ['worktree', 'list', '--porcelain']).catch(() => '');
    const worktrees = parseWorktreeList(listing);
    for (const worktree of worktrees.slice(1)) {
      if ((await realpath(worktree.directory)) === wanted && wanted !== root) {
        return worktree;
      }
    }
    return null;
  }
}

function realpath(directory: string): Promise<string> {
  return fs.realpath(directory).catch(() => path.resolve(directory));
}
