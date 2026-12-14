import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { type ChangedFileDto } from '../../../../shared/contracts/changed-files-ipc';
import { listEnvironmentCheckouts } from '../../../shared/environmentDirectory';
import { changeTypeOf, parsePorcelainZ } from './gitPorcelain';

const execFileAsync = promisify(execFile);

/** Limites da lista: a pasta da aba pode ter milhares de arquivos fora do git (relatórios, evidências). */
const MAX_OWN_FILES = 200;
const MAX_OUTSIDE_FILES = 100;
const OUTSIDE_TTL_MS = 10_000;
const OUTSIDE_CONCURRENCY = 4;

export interface SessionScope {
  readonly workspaceDirectory: string;
  /** Quando o Claude da aba começou (ms); null = sem Claude, só a pasta da aba conta. */
  readonly sessionStartedAtMs: number | null;
}

interface Checkout {
  readonly directory: string;
  /** Prefixo do caminho na lista (`backend/` num ambiente com vários repositórios). */
  readonly prefix: string;
}

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

interface Dated {
  readonly file: ChangedFileDto;
  /** null = não existe mais (apagado). */
  readonly modifiedAtMs: number | null;
}

async function withDates(files: ReadonlyArray<ChangedFileDto>): Promise<Dated[]> {
  return Promise.all(
    files.map(async (file) => {
      const stat = await fs.stat(file.path).catch(() => null);
      return { file, modifiedAtMs: stat?.isFile() ? stat.mtimeMs : null };
    })
  );
}

/** Mais recente primeiro (o que o Claude acabou de mexer fica no topo); apagados no fim. */
function newestFirst(dated: ReadonlyArray<Dated>, limit: number): ChangedFileDto[] {
  return [...dated]
    .sort((a, b) => (b.modifiedAtMs ?? -1) - (a.modifiedAtMs ?? -1))
    .slice(0, limit)
    .map((item) => item.file);
}

/**
 * Arquivos alterados da sessão do Claude, para a lista "Modificados" do Code:
 * - a pasta da aba inteira (cada repositório, num ambiente com vários);
 * - as outras worktrees dos mesmos repositórios (ex.: `boss2.0-wt/<tarefa>`, que o Claude cria fora
 *   da aba), só com arquivos alterados depois que o Claude da aba começou. As antigas ficam de fora.
 * Só lê (`git status`, `git worktree list`, `stat`); nada é escrito.
 */
export class SessionChangedFilesScanner {
  private outsideCache: { key: string; at: number; files: ChangedFileDto[] } | null = null;

  public constructor(
    private readonly gitBinary: string = '/usr/bin/git',
    private readonly now: () => number = () => Date.now()
  ) {}

  public async scan(scope: SessionScope): Promise<ChangedFileDto[]> {
    const checkouts = await this.checkoutsOf(scope.workspaceDirectory);
    const own = await Promise.all(checkouts.map((checkout) => this.changedIn(checkout.directory, checkout.prefix, '')));
    const outside = scope.sessionStartedAtMs === null ? [] : await this.outsideFiles(scope, scope.sessionStartedAtMs, checkouts);
    return [...newestFirst(await withDates(own.flat()), MAX_OWN_FILES), ...outside];
  }

  private async checkoutsOf(workspaceDirectory: string): Promise<Checkout[]> {
    const inner = await listEnvironmentCheckouts(workspaceDirectory);
    if (inner.length === 0) {
      return [{ directory: workspaceDirectory, prefix: '' }];
    }
    return inner.map((relative) => ({ directory: path.join(workspaceDirectory, relative), prefix: `${relative}/` }));
  }

  private async changedIn(directory: string, prefix: string, group: string): Promise<ChangedFileDto[]> {
    const stdout = await this.git(directory, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
    return parsePorcelainZ(stdout).map((entry) => ({
      path: path.join(directory, entry.relativePath),
      label: `${prefix}${entry.relativePath}`,
      group,
      status: changeTypeOf(entry)
    }));
  }

  /** Worktrees de fora: lidas no máximo a cada 10 s (o repositório pode ter dezenas). */
  private async outsideFiles(scope: SessionScope, since: number, checkouts: ReadonlyArray<Checkout>): Promise<ChangedFileDto[]> {
    const key = `${scope.workspaceDirectory}\0${since}`;
    const cached = this.outsideCache;
    if (cached && cached.key === key && this.now() - cached.at < OUTSIDE_TTL_MS) {
      return cached.files;
    }
    const worktrees = await this.outsideWorktrees(scope.workspaceDirectory, checkouts);
    const files: Dated[] = [];
    for (let index = 0; index < worktrees.length; index += OUTSIDE_CONCURRENCY) {
      const batch = worktrees.slice(index, index + OUTSIDE_CONCURRENCY);
      const lists = await Promise.all(batch.map((worktree) => this.touchedSince(worktree, since)));
      files.push(...lists.flat());
    }
    const newest = newestFirst(files, MAX_OUTSIDE_FILES);
    this.outsideCache = { key, at: this.now(), files: newest };
    return newest;
  }

  private async outsideWorktrees(workspaceDirectory: string, checkouts: ReadonlyArray<Checkout>): Promise<string[]> {
    const found = new Set<string>();
    for (const checkout of checkouts) {
      const stdout = await this.git(checkout.directory, ['worktree', 'list', '--porcelain']);
      for (const line of stdout.split('\n')) {
        const worktree = line.startsWith('worktree ') ? line.slice('worktree '.length) : null;
        if (worktree && !isInside(worktree, workspaceDirectory)) {
          found.add(worktree);
        }
      }
    }
    return [...found].sort();
  }

  /** Alterados na worktree depois de `since`; apagados ficam de fora (não há como saber quando). */
  private async touchedSince(worktree: string, since: number): Promise<Dated[]> {
    const dated = await withDates(await this.changedIn(worktree, '', path.basename(worktree)));
    return dated.filter((item) => (item.modifiedAtMs ?? 0) >= since);
  }

  private async git(directory: string, args: ReadonlyArray<string>): Promise<string> {
    try {
      const { stdout } = await execFileAsync(this.gitBinary, ['-C', directory, ...args], { maxBuffer: 8 * 1024 * 1024 });
      return stdout;
    } catch {
      return '';
    }
  }
}
