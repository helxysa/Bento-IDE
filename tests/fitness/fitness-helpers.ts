import fs from 'node:fs';
import path from 'node:path';

export const REPO_ROOT = path.resolve(__dirname, '../..');

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'out', 'lib', 'src-gen']);

function shouldIncludeFile(
  fileName: string,
  extensions: ReadonlyArray<string>,
  excludeSpecs: boolean
): boolean {
  const matchesExt = extensions.some((ext) => fileName.endsWith(ext));
  if (!matchesExt) {
    return false;
  }

  if (!excludeSpecs) {
    return true;
  }

  return !fileName.endsWith('.spec.ts') && !fileName.endsWith('.spec.tsx');
}

export function collectFiles(
  directory: string,
  extensions: ReadonlyArray<string>,
  excludeSpecs = true
): string[] {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const results: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, extensions, excludeSpecs));
      continue;
    }

    if (shouldIncludeFile(entry.name, extensions, excludeSpecs)) {
      results.push(fullPath);
    }
  }

  return results;
}

export function extractImportSpecifiers(sourceCode: string): string[] {
  const specifiers: string[] = [];
  const importRegex = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const requireRegex = /require\(\s*['"]([^'"]+)['"]\s*\)/g;

  for (const regex of [importRegex, requireRegex]) {
    let match = regex.exec(sourceCode);
    while (match !== null) {
      if (match[1]) {
        specifiers.push(match[1]);
      }
      match = regex.exec(sourceCode);
    }
  }

  return specifiers;
}

export function toRelativeRepoPath(filePath: string): string {
  return path.relative(REPO_ROOT, filePath).replaceAll('\\', '/');
}
