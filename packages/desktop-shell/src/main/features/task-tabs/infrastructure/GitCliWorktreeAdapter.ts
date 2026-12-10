import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  type ProvisionWorktreeRequest,
  type ProvisionWorktreeResult,
  type WorktreeGateway
} from '@bento/core-domain';
import { linkSharedDependencies } from './SharedDependencyLinker';
import { addExcludeEntries, removeExcludeEntries } from './GitInfoExclude';
import {
  AUTOMATIC_CLAUDE_PATHS,
  linkProjectSharedPaths,
  unlinkProjectSharedPaths
} from './SharedPathsLinker';

const execFileAsync = promisify(execFile);

export function resolveDefaultWorktreesRoot(): string {
  const overrideDir = process.env['BENTO_WORKTREES_DIR']?.trim();
  if (overrideDir && overrideDir.length > 0) {
    return overrideDir;
  }
  const xdgDataHome = process.env['XDG_DATA_HOME']?.trim();
  const baseDataDir =
    xdgDataHome && xdgDataHome.length > 0
      ? xdgDataHome
      : path.join(os.homedir(), '.local', 'share');
  return path.join(baseDataDir, 'bento', 'worktrees');
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.lstat(targetPath);
    return true;
  } catch {
    return false;
  }
}

export class GitCliWorktreeAdapter implements WorktreeGateway {
  public constructor(
    private readonly worktreesRoot: string = resolveDefaultWorktreesRoot(),
    private readonly gitBinary: string = '/usr/bin/git'
  ) {}

  public async provision(
    request: ProvisionWorktreeRequest
  ): Promise<ProvisionWorktreeResult> {
    if (request.isRootTab) {
      return { workspaceDirectory: request.projectRootPath, branchName: null };
    }

    const hasGitHead = await this.hasValidGitHead(request.projectRootPath);
    if (!hasGitHead) {
      return { workspaceDirectory: request.projectRootPath, branchName: null };
    }

    const projectWorktreesDir = path.join(this.worktreesRoot, request.projectSlug);
    await fs.mkdir(projectWorktreesDir, { recursive: true });

    const targetDir = path.join(projectWorktreesDir, request.tabSlug);
    const branchName = `bento/${request.tabSlug}`;

    const startPoint = request.baseBranch
      ? await this.resolveStartPoint(request.projectRootPath, request.baseBranch)
      : 'HEAD';

    await this.runGit(request.projectRootPath, [
      'worktree',
      'add',
      '-b',
      branchName,
      targetDir,
      startPoint
    ]);

    await this.copyEnvFiles(request.projectRootPath, targetDir);
    const dependencySource = await this.resolveDependencySource(
      request.projectRootPath,
      request.baseBranch
    );
    const report = await linkSharedDependencies(dependencySource, targetDir);
    const shared = await linkProjectSharedPaths(
      request.projectRootPath,
      targetDir,
      [...AUTOMATIC_CLAUDE_PATHS, ...(request.sharedPaths ?? [])]
    );
    const toExclude = [...report.linked, ...shared.linked.map((item) => `/${item}`)];
    if (toExclude.length > 0) {
      await this.excludeLocalEntries(targetDir, toExclude);
    }

    const baseBranch =
      request.baseBranch ?? (await this.currentBranchName(request.projectRootPath));
    return { workspaceDirectory: targetDir, branchName, baseBranch };
  }

  public async hasUncommittedChanges(workspaceDirectory: string): Promise<boolean> {
    if (!(await pathExists(workspaceDirectory))) {
      return false;
    }

    try {
      const stdout = await this.runGit(workspaceDirectory, ['status', '--porcelain']);
      return stdout.trim().length > 0;
    } catch {
      return false;
    }
  }

  public async remove(
    workspaceDirectory: string,
    branchName: string | null
  ): Promise<void> {
    if (!this.isManagedWorktreePath(workspaceDirectory)) {
      return;
    }
    if (!(await pathExists(workspaceDirectory))) {
      return;
    }

    const commonGitDir = await this.resolveCommonGitDir(workspaceDirectory);
    if (commonGitDir) {
      const mainRepoDir = path.dirname(commonGitDir);
      await this.runGit(mainRepoDir, ['worktree', 'remove', '--force', workspaceDirectory]);
      if (branchName) {
        await this.deleteBranchQuietly(mainRepoDir, branchName);
      }
      return;
    }

    await fs.rm(workspaceDirectory, { recursive: true, force: true });
  }

  private isManagedWorktreePath(targetDir: string): boolean {
    const resolvedRoot = path.resolve(this.worktreesRoot);
    const resolvedTarget = path.resolve(targetDir);
    const relative = path.relative(resolvedRoot, resolvedTarget);
    return relative.length > 0 && !relative.startsWith('..') && !path.isAbsolute(relative);
  }

  /**
   * Local primeiro, depois remota (`origin/<branch>`). Nunca cai silenciosamente em outra branch:
   * se a base foi removida, o usuário precisa saber.
   */
  private async resolveStartPoint(repoDir: string, branch: string): Promise<string> {
    if (await this.refExists(repoDir, `refs/heads/${branch}`)) {
      return branch;
    }
    const remotes = (await this.runGit(repoDir, ['remote'])).split('\n').map((r) => r.trim());
    for (const remote of remotes.filter((name) => name.length > 0)) {
      if (await this.refExists(repoDir, `refs/remotes/${remote}/${branch}`)) {
        return `${remote}/${branch}`;
      }
    }
    throw new Error(
      `A branch base "${branch}" não existe mais. Reconfigure as branches principais do projeto.`
    );
  }

  /** Branch atual do projeto (origem quando nenhuma base foi escolhida); null em HEAD destacado. */
  private async currentBranchName(repoDir: string): Promise<string | null> {
    try {
      const name = (await this.runGit(repoDir, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
      return name.length > 0 && name !== 'HEAD' ? name : null;
    } catch {
      return null;
    }
  }

  private async refExists(repoDir: string, ref: string): Promise<boolean> {
    try {
      await this.runGit(repoDir, ['show-ref', '--verify', '--quiet', ref]);
      return true;
    } catch {
      return false;
    }
  }

  /** Prefere o checkout que está na branch base (suas dependências batem com ela); senão a raiz. */
  private async resolveDependencySource(
    repoDir: string,
    baseBranch: string | undefined
  ): Promise<string> {
    if (!baseBranch) {
      return repoDir;
    }
    try {
      const listing = await this.runGit(repoDir, ['worktree', 'list', '--porcelain']);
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

  private async hasValidGitHead(directory: string): Promise<boolean> {
    try {
      await this.runGit(directory, ['rev-parse', '--verify', 'HEAD']);
      return true;
    } catch {
      return false;
    }
  }

  private async resolveCommonGitDir(directory: string): Promise<string | null> {
    try {
      const raw = await this.runGit(directory, ['rev-parse', '--git-common-dir']);
      const trimmed = raw.trim();
      if (trimmed.length === 0) {
        return null;
      }
      return path.resolve(directory, trimmed);
    } catch {
      return null;
    }
  }

  private async copyEnvFiles(sourceDir: string, targetDir: string): Promise<void> {
    const entries = await fs.readdir(sourceDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.startsWith('.env')) {
        continue;
      }
      const srcPath = path.join(sourceDir, entry.name);
      const destPath = path.join(targetDir, entry.name);
      if (!(await pathExists(destPath))) {
        await fs.copyFile(srcPath, destPath);
      }
    }
  }

  private async excludeLocalEntries(
    worktreeDir: string,
    entries: ReadonlyArray<string>
  ): Promise<void> {
    const commonGitDir = await this.resolveCommonGitDir(worktreeDir);
    if (commonGitDir) {
      await addExcludeEntries(commonGitDir, entries);
    }
  }

  public async unlinkSharedPaths(
    projectRootPath: string,
    workspaceDirectories: ReadonlyArray<string>,
    paths: ReadonlyArray<string>
  ): Promise<number> {
    const removed = await unlinkProjectSharedPaths(projectRootPath, workspaceDirectories, paths);
    const commonGitDir = await this.resolveCommonGitDir(projectRootPath);
    if (commonGitDir) {
      await removeExcludeEntries(commonGitDir, paths.map((item) => `/${item}`));
    }
    return removed;
  }

  private async deleteBranchQuietly(repoDir: string, branchName: string): Promise<void> {
    try {
      await this.runGit(repoDir, ['branch', '-D', branchName]);
    } catch {
      // Branch já removida ou inexistente
    }
  }

  private async runGit(cwd: string, args: ReadonlyArray<string>): Promise<string> {
    const { stdout } = await execFileAsync(this.gitBinary, ['-C', cwd, ...args], {
      encoding: 'utf-8'
    });
    return stdout;
  }
}
