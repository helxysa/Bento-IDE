import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  type ProvisionWorktreeRequest,
  type ProvisionWorktreeResult,
  type WorktreeGateway
} from '@bento/core-domain';
import { findEnvironmentRoot, removeEnvironmentIfEmpty } from '../../../shared/environmentDirectory';
import { linkSharedDependencies } from './SharedDependencyLinker';
import { addExcludeEntries, removeExcludeEntries } from './GitInfoExclude';
import {
  AUTOMATIC_CLAUDE_PATHS,
  linkProjectSharedPaths,
  unlinkProjectSharedPaths
} from './SharedPathsLinker';
import {
  currentBranchName,
  hasValidGitHead,
  resolveCommonGitDir,
  resolveDependencySource,
  resolveStartPoint,
  runGit
} from './gitRepoQueries';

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

    const hasGitHead = await hasValidGitHead(this.gitBinary, request.projectRootPath);
    if (!hasGitHead) {
      return { workspaceDirectory: request.projectRootPath, branchName: null };
    }

    const targetDir =
      request.targetDirectory ?? path.join(this.worktreesRoot, request.projectSlug, request.tabSlug);
    await fs.mkdir(path.dirname(targetDir), { recursive: true });
    const branchName = `bento/${request.tabSlug}`;

    const startPoint = request.baseBranch
      ? await resolveStartPoint(this.gitBinary, request.projectRootPath, request.baseBranch)
      : 'HEAD';

    await runGit(this.gitBinary, request.projectRootPath, [
      'worktree',
      'add',
      '-b',
      branchName,
      targetDir,
      startPoint
    ]);

    try {
      return await this.prepareWorktree(request, targetDir, branchName);
    } catch (error) {
      await this.discardFreshWorktree(request.projectRootPath, targetDir, branchName);
      throw error;
    }
  }

  /** Worktree criada nesta mesma chamada e que não ficou pronta: nada do usuário está nela. */
  private async discardFreshWorktree(repoDir: string, targetDir: string, branchName: string): Promise<void> {
    try {
      await runGit(this.gitBinary, repoDir, ['worktree', 'remove', '--force', targetDir]);
    } catch {
      await fs.rm(targetDir, { recursive: true, force: true });
      await runGit(this.gitBinary, repoDir, ['worktree', 'prune']).catch(() => '');
    }
    await this.deleteBranchQuietly(repoDir, branchName);
  }

  private async prepareWorktree(
    request: ProvisionWorktreeRequest,
    targetDir: string,
    branchName: string
  ): Promise<ProvisionWorktreeResult> {
    // A branch atual não depende dos arquivos: sai junto. `.env` antes dos links (um `.env`
    // compartilhado vira link; a cópia não pode escrever através dele).
    const baseBranchPromise = request.baseBranch ?? currentBranchName(this.gitBinary, request.projectRootPath);
    await this.copyEnvFiles(request.projectRootPath, targetDir);
    const toExclude = await this.linkShared(request, targetDir);
    if (toExclude.length > 0) {
      await this.excludeLocalEntries(targetDir, toExclude);
    }
    return { workspaceDirectory: targetDir, branchName, baseBranch: await baseBranchPromise };
  }

  /** Dependências antes das pastas compartilhadas: as duas criam links na raiz da worktree. */
  private async linkShared(request: ProvisionWorktreeRequest, targetDir: string): Promise<string[]> {
    const dependencySource = await resolveDependencySource(this.gitBinary, request.projectRootPath, request.baseBranch);
    const report = await linkSharedDependencies(dependencySource, targetDir);
    const shared = await linkProjectSharedPaths(request.projectRootPath, targetDir, [
      ...AUTOMATIC_CLAUDE_PATHS,
      ...(request.sharedPaths ?? [])
    ]);
    return [...report.linked, ...shared.linked.map((item) => `/${item}`)];
  }

  public async hasUncommittedChanges(workspaceDirectory: string): Promise<boolean> {
    if (!(await pathExists(workspaceDirectory))) {
      return false;
    }

    try {
      const stdout = await runGit(this.gitBinary, workspaceDirectory, ['status', '--porcelain']);
      return stdout.trim().length > 0;
    } catch {
      return false;
    }
  }

  /** Só remove na área gerenciada ou dentro de pasta de ambiente com a marca `.bento-ambiente`. */
  public async remove(
    workspaceDirectory: string,
    branchName: string | null
  ): Promise<void> {
    const environmentRoot = await findEnvironmentRoot(workspaceDirectory);
    if (!this.isManagedWorktreePath(workspaceDirectory) && !environmentRoot) {
      return;
    }
    if (await pathExists(workspaceDirectory)) {
      await this.removeExisting(workspaceDirectory, branchName, environmentRoot === null);
    }
    if (environmentRoot) {
      await removeEnvironmentIfEmpty(environmentRoot);
    }
  }

  /** `allowPlainDelete`: pasta sem Git só é apagada na área gerenciada, nunca dentro da pasta vinculada. */
  private async removeExisting(
    workspaceDirectory: string,
    branchName: string | null,
    allowPlainDelete: boolean
  ): Promise<void> {
    const commonGitDir = await resolveCommonGitDir(this.gitBinary, workspaceDirectory);
    if (commonGitDir) {
      const mainRepoDir = path.dirname(commonGitDir);
      await runGit(this.gitBinary, mainRepoDir, ['worktree', 'remove', '--force', workspaceDirectory]);
      if (branchName) {
        await this.deleteBranchQuietly(mainRepoDir, branchName);
      }
      return;
    }
    if (allowPlainDelete) {
      await fs.rm(workspaceDirectory, { recursive: true, force: true });
    }
  }

  private isManagedWorktreePath(targetDir: string): boolean {
    const resolvedRoot = path.resolve(this.worktreesRoot);
    const resolvedTarget = path.resolve(targetDir);
    const relative = path.relative(resolvedRoot, resolvedTarget);
    return relative.length > 0 && !relative.startsWith('..') && !path.isAbsolute(relative);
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
    const commonGitDir = await resolveCommonGitDir(this.gitBinary, worktreeDir);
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
    const commonGitDir = await resolveCommonGitDir(this.gitBinary, projectRootPath);
    if (commonGitDir) {
      await removeExcludeEntries(commonGitDir, paths.map((item) => `/${item}`));
    }
    return removed;
  }

  private async deleteBranchQuietly(repoDir: string, branchName: string): Promise<void> {
    try {
      await runGit(this.gitBinary, repoDir, ['branch', '-D', branchName]);
    } catch {
      // Branch já removida ou inexistente
    }
  }
}
