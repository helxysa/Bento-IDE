import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectFiles,
  extractImportSpecifiers,
  REPO_ROOT,
  toRelativeRepoPath
} from './fitness-helpers';

const FORBIDDEN_DOMAIN_MODULES = [
  'electron',
  'react',
  'react-dom',
  'fs',
  'node:fs',
  'fs/promises',
  'node:fs/promises',
  'child_process',
  'node:child_process'
];

describe('FF-01: Pureza do Domínio & Separação Estrita de Camadas', () => {
  it('core-domain não deve importar Electron, React, Theia, fs ou child_process', () => {
    const coreDir = path.join(REPO_ROOT, 'packages/core-domain/src');
    const files = collectFiles(coreDir, ['.ts', '.tsx']);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const imports = extractImportSpecifiers(content);

      for (const spec of imports) {
        const isForbiddenExact = FORBIDDEN_DOMAIN_MODULES.includes(spec);
        const isForbiddenPrefix = spec.startsWith('@theia/') || spec.startsWith('electron/');
        if (isForbiddenExact || isForbiddenPrefix) {
          violations.push(`${toRelativeRepoPath(file)} importa "${spec}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('renderer/ui nunca deve importar electron, main ou infrastructure diretamente', () => {
    const rendererDir = path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer');
    const files = collectFiles(rendererDir, ['.ts', '.tsx']);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const imports = extractImportSpecifiers(content);

      for (const spec of imports) {
        const isForbidden =
          spec === 'electron' ||
          spec.startsWith('electron/') ||
          spec.includes('/main/') ||
          spec.includes('/infrastructure/');

        if (isForbidden) {
          violations.push(`${toRelativeRepoPath(file)} importa "${spec}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('componentes .tsx não devem chamar window.bentoApi diretamente (usar hooks)', () => {
    const rendererDir = path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer');
    const tsxFiles = collectFiles(rendererDir, ['.tsx']);
    const violations: string[] = [];

    for (const file of tsxFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      if (content.includes('window.bentoApi') || content.includes('bentoApi.')) {
        violations.push(`${toRelativeRepoPath(file)} acessa bentoApi diretamente no componente`);
      }
    }

    expect(violations).toEqual([]);
  });
});
