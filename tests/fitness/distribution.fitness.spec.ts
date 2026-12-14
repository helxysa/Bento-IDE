import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

const MAIN_DIR = path.join(REPO_ROOT, 'packages/desktop-shell/src/main');
const NODE_RUNTIME = path.join(MAIN_DIR, 'shared', 'nodeRuntime.ts');
/** `spawn('node'`, `command: 'node'`, `|| 'node'`: o executável não garante `node` na máquina. */
const HARDCODED_NODE = /(?:spawn|execFile|fork)\(\s*['"]node['"]|command:\s*['"]node['"]|\|\|\s*['"]node['"]/;

describe('FF-28: processo Node filho usa resolveNodeRuntime', () => {
  it('nenhum arquivo do main roda `node` fixo (no AppImage o Node é o próprio Electron)', () => {
    const violations = collectFiles(MAIN_DIR, ['.ts'])
      .filter((file) => file !== NODE_RUNTIME && HARDCODED_NODE.test(fs.readFileSync(file, 'utf-8')))
      .map(toRelativeRepoPath);
    expect(violations).toEqual([]);
  });
});

describe('FF-29: o executável fecha com o que o electron-builder precisa', () => {
  const shellDir = path.join(REPO_ROOT, 'packages/desktop-shell');
  const pkg = JSON.parse(fs.readFileSync(path.join(shellDir, 'package.json'), 'utf-8')) as {
    devDependencies: Record<string, string>;
  };
  const builderConfig = fs.readFileSync(path.join(shellDir, 'electron-builder.yml'), 'utf-8');

  it('Electron em versão exata (o electron-builder baixa o binário dessa versão)', () => {
    expect(pkg.devDependencies['electron']).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('o Theia empacotado vai para resources/theia/lib, onde o main procura', () => {
    expect(builderConfig).toContain('from: ../ide-workbench/app-browser/lib');
    expect(builderConfig).toContain('to: theia/lib');
    expect(fs.readFileSync(path.join(MAIN_DIR, 'bootstrap', 'bentoPaths.ts'), 'utf-8')).toContain(
      "path.join(process.resourcesPath, 'theia')"
    );
  });
});
