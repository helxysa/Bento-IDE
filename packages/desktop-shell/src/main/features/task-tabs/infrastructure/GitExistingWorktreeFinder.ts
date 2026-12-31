import path from 'node:path';
import { type ExistingWorktree, type ExistingWorktreeFinder, sameDirectory } from '@bento/core-domain';
import { type GitRunner } from '../../../shared/gitRunner';
import { realDirectory } from '../../../shared/realDirectory';
import { listWorktrees } from '../../../shared/worktreeList';

/** Confere no Git que a pasta é uma worktree do projeto (nunca a raiz) antes de abrir uma aba nela. */
export class GitExistingWorktreeFinder implements ExistingWorktreeFinder {
  public constructor(private readonly git: GitRunner) {}

  public async find(projectRootPath: string, directory: string): Promise<ExistingWorktree | null> {
    const [root, wanted] = await Promise.all([realDirectory(projectRootPath), realDirectory(directory)]);
    const worktrees = await listWorktrees(this.git, projectRootPath).catch(() => []);
    for (const worktree of worktrees.slice(1)) {
      if (sameDirectory(await realDirectory(worktree.directory), wanted) && !sameDirectory(wanted, root)) {
        return { directory: path.resolve(worktree.directory), branchName: worktree.branchName };
      }
    }
    return null;
  }
}
