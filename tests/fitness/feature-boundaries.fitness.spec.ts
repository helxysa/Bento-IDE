import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectFiles,
  extractImportSpecifiers,
  REPO_ROOT,
  toRelativeRepoPath
} from './fitness-helpers';

function getFeatureName(relativePath: string): string | null {
  const match = /\/features\/([^/]+)\//.exec(relativePath);
  return match?.[1] ?? null;
}

describe('FF-02: Encapsulamento Entre Features (Apenas Public API index.ts)', () => {
  it('nenhuma feature deve importar arquivos internos de outra feature', () => {
    const packagesDir = path.join(REPO_ROOT, 'packages');
    const files = collectFiles(packagesDir, ['.ts', '.tsx']);
    const violations: string[] = [];

    for (const file of files) {
      const relativeFile = toRelativeRepoPath(file);
      const currentFeature = getFeatureName(relativeFile);
      if (!currentFeature) {
        continue;
      }

      const content = fs.readFileSync(file, 'utf-8');
      const imports = extractImportSpecifiers(content);

      for (const spec of imports) {
        if (!spec.startsWith('.')) {
          continue;
        }

        const resolvedTarget = toRelativeRepoPath(path.resolve(path.dirname(file), spec));
        const targetFeature = getFeatureName(resolvedTarget);
        if (!targetFeature || targetFeature === currentFeature) {
          continue;
        }

        const isPublicIndex =
          resolvedTarget.endsWith(`/features/${targetFeature}`) ||
          resolvedTarget.endsWith(`/features/${targetFeature}/index`) ||
          resolvedTarget.endsWith(`/features/${targetFeature}/index.ts`);

        if (!isPublicIndex) {
          violations.push(
            `${relativeFile} fura encapsulamento de "${targetFeature}" via "${spec}"`
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
