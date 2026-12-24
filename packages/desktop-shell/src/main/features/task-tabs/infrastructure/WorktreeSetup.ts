import fs from 'node:fs/promises';
import path from 'node:path';
import { linkSharedDependencies } from './SharedDependencyLinker';
import { addExcludeEntries } from './GitInfoExclude';
import { AUTOMATIC_CLAUDE_PATHS, linkProjectSharedPaths } from './SharedPathsLinker';
import { resolveCommonGitDir, resolveDependencySource } from './gitRepoQueries';

export interface WorktreeSetupRequest {
  readonly projectRootPath: string;
  readonly baseBranch?: string | undefined;
  readonly sharedPaths?: ReadonlyArray<string> | undefined;
}

async function pathExists(targetPath: string): Promise<boolean> {
  return fs.lstat(targetPath).then(
    () => true,
    () => false
  );
}

/** `.env*` da raiz que ainda não existem na worktree (cópia independente). */
async function copyEnvFiles(sourceDir: string, targetDir: string): Promise<void> {
  const entries = await fs.readdir(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    const destPath = path.join(targetDir, entry.name);
    if (entry.isFile() && entry.name.startsWith('.env') && !(await pathExists(destPath))) {
      await fs.copyFile(path.join(sourceDir, entry.name), destPath);
    }
  }
}

/**
 * Configuração do projeto em toda worktree que o Bento cria ou adota, sem o Claude precisar saber
 * quais são: `.env` copiado, dependências (`node_modules`, `.venv`) e pastas compartilhadas por link
 * (sempre `.claude/skills` e `.claude/commands`), e os links fora do git pelo `info/exclude`. Nunca
 * sobrescreve o que a worktree já tem. `.env` antes dos links: um `.env` compartilhado vira link e a
 * cópia não pode escrever através dele.
 */
export async function applyWorktreeSetup(gitBinary: string, request: WorktreeSetupRequest, targetDir: string): Promise<void> {
  await copyEnvFiles(request.projectRootPath, targetDir);
  const dependencySource = await resolveDependencySource(gitBinary, request.projectRootPath, request.baseBranch);
  const report = await linkSharedDependencies(dependencySource, targetDir);
  const shared = await linkProjectSharedPaths(request.projectRootPath, targetDir, [...AUTOMATIC_CLAUDE_PATHS, ...(request.sharedPaths ?? [])]);
  await excludeFromGit(gitBinary, targetDir, [...report.linked, ...shared.linked.map((item) => `/${item}`)]);
}

async function excludeFromGit(gitBinary: string, targetDir: string, toExclude: ReadonlyArray<string>): Promise<void> {
  const commonGitDir = toExclude.length > 0 ? await resolveCommonGitDir(gitBinary, targetDir) : null;
  if (commonGitDir) {
    await addExcludeEntries(commonGitDir, toExclude);
  }
}

/**
 * Skills instaladas depois de a worktree existir (R74): o mesmo link de `.claude/skills` da criação,
 * fora do git. Nunca sobrescreve: pasta própria da worktree ganha só os itens que faltam.
 */
export async function linkProjectSkills(gitBinary: string, projectRootPath: string, targetDir: string): Promise<void> {
  const shared = await linkProjectSharedPaths(projectRootPath, targetDir, ['.claude/skills']);
  await excludeFromGit(gitBinary, targetDir, shared.linked.map((item) => `/${item}`));
}
