import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface ResolvedFileReference {
  readonly absolutePath: string;
  readonly line?: number;
  readonly isDirectory: boolean;
}

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  'dist',
  'out',
  'build',
  '.next',
  '.cache',
  'coverage'
]);
const MAX_VISITED_ENTRIES = 6000;
const MAX_DEPTH = 8;

function splitReference(rawReference: string): { pathPart: string; line?: number } {
  const cleaned = rawReference.trim().replace(/^@+/, '');
  const match = /^(.+?)(?::L?(\d+)|#L(\d+))(?:-L?\d+)?$/.exec(cleaned);
  const pathPart = match?.[1] ?? cleaned;
  const lineRaw = match?.[2] ?? match?.[3];
  const line = lineRaw ? Number.parseInt(lineRaw, 10) : undefined;
  return typeof line === 'number' && !Number.isNaN(line) ? { pathPart, line } : { pathPart };
}

async function statKind(target: string): Promise<'file' | 'dir' | null> {
  try {
    const stat = await fs.stat(target);
    return stat.isDirectory() ? 'dir' : 'file';
  } catch {
    return null;
  }
}

interface SuffixScan {
  readonly root: string;
  readonly wanted: string;
  visited: number;
}

interface DirectoryScan {
  readonly found: string | null;
  readonly exhausted: boolean;
  readonly subdirectories: ReadonlyArray<string>;
}

async function scanDirectory(directory: string, scan: SuffixScan): Promise<DirectoryScan> {
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  const subdirectories: string[] = [];
  for (const entry of entries) {
    scan.visited += 1;
    if (scan.visited > MAX_VISITED_ENTRIES) {
      return { found: null, exhausted: true, subdirectories };
    }
    const full = path.join(directory, entry.name);
    const relative = path.relative(scan.root, full).split(path.sep).join('/');
    if (relative === scan.wanted || relative.endsWith(`/${scan.wanted}`)) {
      return { found: full, exhausted: false, subdirectories };
    }
    if (entry.isDirectory() && !IGNORED_DIRECTORIES.has(entry.name)) {
      subdirectories.push(full);
    }
  }
  return { found: null, exhausted: false, subdirectories };
}

/**
 * O chat costuma citar caminhos relativos a uma pasta de contexto ("backend/" e depois
 * "start/routes.ts"). Se o caminho não existe a partir da raiz, procura um que termine igual.
 */
async function findBySuffix(root: string, suffix: string): Promise<string | null> {
  const scan: SuffixScan = { root, wanted: suffix.split(path.sep).join('/'), visited: 0 };
  let level = [root];
  for (let depth = 0; depth <= MAX_DEPTH && level.length > 0; depth += 1) {
    const next: string[] = [];
    for (const directory of level) {
      const result = await scanDirectory(directory, scan);
      if (result.found !== null || result.exhausted) {
        return result.found;
      }
      next.push(...result.subdirectories);
    }
    level = next;
  }
  return null;
}

export async function resolveFileReference(
  workspaceDirectory: string,
  rawReference: string
): Promise<ResolvedFileReference> {
  const { pathPart, line } = splitReference(rawReference);
  const trimmed = pathPart.replace(/\/+$/, '') || pathPart;
  const direct = path.isAbsolute(trimmed) ? trimmed : path.resolve(workspaceDirectory, trimmed);
  let absolutePath = direct;
  let kind = await statKind(direct);
  if (kind === null && !path.isAbsolute(trimmed)) {
    const found = await findBySuffix(workspaceDirectory, path.normalize(trimmed));
    if (found) {
      absolutePath = found;
      kind = await statKind(found);
    }
  }
  const base = { absolutePath, isDirectory: kind === 'dir' };
  return typeof line === 'number' ? { ...base, line } : base;
}
