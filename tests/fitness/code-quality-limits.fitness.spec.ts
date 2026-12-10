import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

const MAX_CODE_LINES = 250;
const EXPLICIT_ANY_PATTERNS = [/:\s*any\b/, /\bas\s+any\b/, /<\s*any\s*>/];

function countUsefulLines(content: string): number {
  return content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('//')).length;
}

describe('FF-03: Coesão, Limite de 250 Linhas & Zero Explicit Any', () => {
  it('nenhum arquivo de produção deve ultrapassar 250 linhas úteis', () => {
    const packagesDir = path.join(REPO_ROOT, 'packages');
    const files = collectFiles(packagesDir, ['.ts', '.tsx']);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const usefulLines = countUsefulLines(content);
      if (usefulLines > MAX_CODE_LINES) {
        violations.push(`${toRelativeRepoPath(file)} possui ${usefulLines} linhas (máx: ${MAX_CODE_LINES})`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('nenhum arquivo de produção deve usar o tipo any explícito', () => {
    const packagesDir = path.join(REPO_ROOT, 'packages');
    const files = collectFiles(packagesDir, ['.ts', '.tsx']);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');

      lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) {
          return;
        }
        const hasAny = EXPLICIT_ANY_PATTERNS.some((pattern) => pattern.test(trimmed));
        if (hasAny) {
          violations.push(`${toRelativeRepoPath(file)}:${index + 1} contém "any"`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
