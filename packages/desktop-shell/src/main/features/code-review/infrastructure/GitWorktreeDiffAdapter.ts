import fs from 'node:fs/promises';
import path from 'node:path';
import {
  type FileChangeSnapshot,
  type UnreviewableReason,
  type WorktreeDiffGateway
} from '@bento/core-domain';
import { type GitRunner } from '../../../shared/gitRunner';
import { changeTypeOf, isPendingReview, parseCatFileBatch, type PorcelainEntry, parsePorcelainZ } from './gitPorcelain';

const MAX_REVIEWABLE_BYTES = 512 * 1024;
// shortcut: acima disto (soma das versões do git) a leitura volta a um git por arquivo, dividir em blocos se acontecer.
const MAX_BASES_BYTES = 64 * 1024 * 1024;
const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'svgz', 'pdf', 'zip', 'gz', 'tar', 'tgz',
  '7z', 'rar', 'mp3', 'mp4', 'mov', 'avi', 'woff', 'woff2', 'ttf', 'otf', 'eot', 'jar', 'class',
  'so', 'dll', 'exe', 'bin', 'sqlite', 'db', 'lockb'
]);

function isBinaryPath(relativePath: string): boolean {
  const extension = relativePath.split('.').pop()?.toLowerCase() ?? '';
  return BINARY_EXTENSIONS.has(extension);
}

function looksBinary(content: string): boolean {
  return content.slice(0, 8000).includes('\u0000');
}

interface ReviewItem {
  readonly entry: PorcelainEntry;
  readonly modifiedAtMs: number;
  /** Binário ou grande demais: aparece na lista (nunca some), só sem diff de texto. */
  readonly blocked: UnreviewableReason | null;
}

export class GitWorktreeDiffAdapter implements WorktreeDiffGateway {
  public constructor(private readonly git: GitRunner) {}

  public async listChangedFiles(
    workspaceDirectory: string
  ): Promise<ReadonlyArray<FileChangeSnapshot>> {
    return this.buildSnapshots(workspaceDirectory, await this.readUnstagedPorcelain(workspaceDirectory));
  }

  public async getFileChange(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<FileChangeSnapshot | null> {
    const entries = await this.readUnstagedPorcelain(workspaceDirectory);
    const [snapshot] = await this.buildSnapshots(workspaceDirectory, entries.filter((entry) => entry.relativePath === relativePath));
    return snapshot ?? null;
  }

  public async acceptFile(workspaceDirectory: string, relativePath: string): Promise<void> {
    await this.runGit(workspaceDirectory, ['add', '--', relativePath]);
  }

  public async rejectFile(workspaceDirectory: string, relativePath: string): Promise<void> {
    const entries = await this.readUnstagedPorcelain(workspaceDirectory);
    const matched = entries.find((entry) => entry.relativePath === relativePath);
    if (!matched) {
      return;
    }

    if (matched.statusCode === '??') {
      const fullPath = path.resolve(workspaceDirectory, relativePath);
      await fs.rm(fullPath, { force: true });
      return;
    }

    await this.runGit(workspaceDirectory, ['checkout', '--', relativePath]);
  }

  public async acceptAll(workspaceDirectory: string): Promise<void> {
    await this.runGit(workspaceDirectory, ['add', '-A']);
  }

  public async currentBranch(workspaceDirectory: string): Promise<string | null> {
    try {
      const name = (await this.runGit(workspaceDirectory, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
      return name === '' || name === 'HEAD' ? null : name;
    } catch {
      return null;
    }
  }

  private async readUnstagedPorcelain(
    workspaceDirectory: string
  ): Promise<ReadonlyArray<PorcelainEntry>> {
    try {
      const stdout = await this.runGit(workspaceDirectory, [
        'status',
        '--porcelain=v1',
        '-z',
        '--untracked-files=all'
      ]);
      return parsePorcelainZ(stdout).filter(isPendingReview);
    } catch {
      return [];
    }
  }

  private async buildSnapshots(workspaceDirectory: string, entries: ReadonlyArray<PorcelainEntry>): Promise<FileChangeSnapshot[]> {
    const items: ReviewItem[] = [];
    for (const entry of entries) {
      const stat = await this.statForReview(workspaceDirectory, entry.relativePath);
      if (stat) {
        items.push({ entry, modifiedAtMs: stat.modifiedAtMs, blocked: isBinaryPath(entry.relativePath) ? 'binary' : stat.tooLarge ? 'too-large' : null });
      }
    }
    const tracked = items.filter((item) => item.blocked === null && item.entry.statusCode !== '??').map((item) => item.entry.relativePath);
    const bases = await this.readBases(workspaceDirectory, tracked);
    const snapshots: FileChangeSnapshot[] = [];
    for (const item of items) {
      snapshots.push(await this.buildSnapshot(workspaceDirectory, item, bases.get(item.entry.relativePath) ?? ''));
    }
    return snapshots;
  }

  private async buildSnapshot(workspaceDirectory: string, { entry, modifiedAtMs, blocked }: ReviewItem, beforeContent: string): Promise<FileChangeSnapshot> {
    const changeType = changeTypeOf(entry);
    const base = { relativePath: entry.relativePath, changeType, modifiedAtMs };
    if (blocked) {
      return { ...base, beforeContent: '', afterContent: '', unreviewable: blocked };
    }
    const afterContent =
      changeType === 'deleted' ? '' : await this.readDiskContent(path.resolve(workspaceDirectory, entry.relativePath));
    if (looksBinary(afterContent) || looksBinary(beforeContent)) {
      return { ...base, beforeContent: '', afterContent: '', unreviewable: 'binary' };
    }
    return { ...base, beforeContent, afterContent };
  }

  /** null = pasta (repositório aninhado); senão quando mudou e se é grande demais para diff. */
  private async statForReview(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<{ modifiedAtMs: number; tooLarge: boolean } | null> {
    const stat = await fs.stat(path.resolve(workspaceDirectory, relativePath)).catch(() => null);
    if (stat?.isDirectory()) {
      return null;
    }
    return { modifiedAtMs: stat?.mtimeMs ?? 0, tooLarge: (stat?.size ?? 0) > MAX_REVIEWABLE_BYTES };
  }

  /**
   * Base = índice: o que já foi aceito (✓ = git add) não volta como mudança; sem índice, HEAD. Um git só para
   * todos: a lista é relida a cada 1,5 s, e um por arquivo eram dezenas de programas por segundo.
   */
  private async readBases(workspaceDirectory: string, relativePaths: ReadonlyArray<string>): Promise<ReadonlyMap<string, string>> {
    const bases = new Map<string, string>();
    // O pedido é uma linha por arquivo: nome com quebra de linha vai sozinho.
    const asked = relativePaths.filter((name) => !name.includes('\n'));
    if (asked.length > 0) {
      const input = asked.map((name) => `:0:${name}\n`).join('');
      const output = await this.git(workspaceDirectory, ['cat-file', '--batch'], { input, encoding: 'latin1', maxBuffer: MAX_BASES_BYTES }).catch(() => '');
      parseCatFileBatch(output, asked.length).forEach((content, index) => {
        if (content !== null) {
          bases.set(asked[index] ?? '', content);
        }
      });
    }
    for (const name of relativePaths.filter((item) => !bases.has(item))) {
      bases.set(name, await this.readGitBaseContent(workspaceDirectory, name));
    }
    return bases;
  }

  private async readGitBaseContent(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<string> {
    try {
      return await this.runGit(workspaceDirectory, ['show', `:${relativePath}`]);
    } catch {
      return this.runGit(workspaceDirectory, ['show', `HEAD:${relativePath}`]).catch(() => '');
    }
  }

  private async readDiskContent(filePath: string): Promise<string> {
    try {
      return await fs.readFile(filePath, 'utf-8');
    } catch {
      return '';
    }
  }

  private async runGit(cwd: string, args: ReadonlyArray<string>): Promise<string> {
    // Nome de arquivo é só um nome: sem isto o git lê `[id]` como padrão e mexe em outro arquivo.
    return this.git(cwd, ['--literal-pathspecs', ...args], { maxBuffer: 16 * 1024 * 1024 });
  }
}
