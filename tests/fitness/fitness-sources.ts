import fs from 'node:fs';
import path from 'node:path';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

export const PRODUCTION_ROOTS = [
  'packages/core-domain/src',
  'packages/desktop-shell/src',
  'packages/ide-workbench/bento-theia-extension/src'
];

export interface SourceFile {
  readonly abs: string;
  readonly rel: string;
  readonly content: string;
}

export function productionSources(): SourceFile[] {
  return PRODUCTION_ROOTS.flatMap((root) => collectFiles(path.join(REPO_ROOT, root), ['.ts', '.tsx'])).map((abs) => ({
    abs,
    rel: toRelativeRepoPath(abs),
    content: fs.readFileSync(abs, 'utf-8')
  }));
}

/** Resolve um import relativo para o arquivo real (.ts, .tsx, /index.ts, .js do ESM do Theia). */
export function resolveRelative(fromAbs: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromAbs), spec.replace(/\.js$/, ''));
  const candidates = [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}
