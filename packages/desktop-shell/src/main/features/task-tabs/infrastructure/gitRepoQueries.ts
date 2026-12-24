import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Consultas ao Git usadas pelo adaptador de worktree (sem efeito no repositório). */
export async function runGit(gitBinary: string, cwd: string, args: ReadonlyArray<string>): Promise<string> {
  const { stdout } = await execFileAsync(gitBinary, ['-C', cwd, ...args], { encoding: 'utf-8' });
  return stdout;
}

export async function refExists(gitBinary: string, repoDir: string, ref: string): Promise<boolean> {
  try {
    await runGit(gitBinary, repoDir, ['show-ref', '--verify', '--quiet', ref]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Local primeiro, depois remota (`origin/<branch>`). Nunca cai silenciosamente em outra branch:
 * se a base foi removida, o usuário precisa saber.
 */
export async function resolveStartPoint(gitBinary: string, repoDir: string, branch: string): Promise<string> {
  if (await refExists(gitBinary, repoDir, `refs/heads/${branch}`)) {
    return branch;
  }
  const remotes = (await runGit(gitBinary, repoDir, ['remote'])).split('\n').map((r) => r.trim());
  for (const remote of remotes.filter((name) => name.length > 0)) {
    if (await refExists(gitBinary, repoDir, `refs/remotes/${remote}/${branch}`)) {
      return `${remote}/${branch}`;
    }
  }
  throw new Error(
    `A branch base "${branch}" não existe mais. Reconfigure as branches principais do projeto.`
  );
}

/** Branch atual do projeto (origem quando nenhuma base foi escolhida); null em HEAD destacado. */
export async function currentBranchName(gitBinary: string, repoDir: string): Promise<string | null> {
  try {
    const name = (await runGit(gitBinary, repoDir, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
    return name.length > 0 && name !== 'HEAD' ? name : null;
  } catch {
    return null;
  }
}

/** Prefere o checkout que está na branch base (suas dependências batem com ela); senão a raiz. */
export async function resolveDependencySource(
  gitBinary: string,
  repoDir: string,
  baseBranch: string | undefined
): Promise<string> {
  if (!baseBranch) {
    return repoDir;
  }
  try {
    const listing = await runGit(gitBinary, repoDir, ['worktree', 'list', '--porcelain']);
    for (const block of listing.split('\n\n')) {
      const lines = block.split('\n');
      const worktreeLine = lines.find((line) => line.startsWith('worktree '));
      const onBase = lines.some((line) => line === `branch refs/heads/${baseBranch}`);
      if (worktreeLine && onBase) {
        return worktreeLine.slice('worktree '.length);
      }
    }
  } catch {
    return repoDir;
  }
  return repoDir;
}

export async function hasValidGitHead(gitBinary: string, directory: string): Promise<boolean> {
  try {
    await runGit(gitBinary, directory, ['rev-parse', '--verify', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

export async function resolveCommonGitDir(gitBinary: string, directory: string): Promise<string | null> {
  try {
    const trimmed = (await runGit(gitBinary, directory, ['rev-parse', '--git-common-dir'])).trim();
    return trimmed.length === 0 ? null : path.resolve(directory, trimmed);
  } catch {
    return null;
  }
}

/**
 * Worktree de tarefa (`create_worktree`): fica em `<repositório>/worktrees/<tarefa>` e é do próprio
 * repositório que a contém. Nunca a pasta principal, nunca de outro repositório.
 */
export async function isTaskWorktreeOfOwnRepository(gitBinary: string, directory: string): Promise<boolean> {
  const commonGitDir = await resolveCommonGitDir(gitBinary, directory);
  if (!commonGitDir || path.basename(commonGitDir) !== '.git') {
    return false;
  }
  const real = await fs.realpath(directory).catch(() => path.resolve(directory));
  const relative = path.relative(path.dirname(commonGitDir), real).split(path.sep);
  return relative.length === 2 && relative[0] === 'worktrees' && (relative[1] ?? '').length > 0;
}
