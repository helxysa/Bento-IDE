import { type GitCallOptions, type GitRunner } from './gitRunner';

export interface ListedWorktree {
  /** Como o git escreve (no Windows, com `/`). */
  readonly directory: string;
  /** null = HEAD destacado. */
  readonly branchName: string | null;
  readonly locked: boolean;
}

/** Único leitor do `git worktree list`: a primeira é a raiz. Falha do git sobe para quem chamou. */
export async function listWorktrees(git: GitRunner, directory: string, options?: GitCallOptions): Promise<ListedWorktree[]> {
  const output = await git(directory, ['worktree', 'list', '--porcelain'], options);
  return output.split(/\r?\n\r?\n/).flatMap((block) => {
    const folder = /^worktree (.+)$/m.exec(block)?.[1];
    return folder ? [{ directory: folder, branchName: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null, locked: /^locked/m.test(block) }] : [];
  });
}
