import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

/** Apagar pasta de teste (`rm` recursivo) sem `maxRetries` nas opções. */
const BARE_CLEANUP = /\{\s*recursive: true(?:,\s*force: true)?\s*\}\s*\)/;
const REMOVAL = /\brm(?:Sync)?\(/;
/** No Node 22 do CI, `rmSync` ignora `maxRetries`: só o `rm` assíncrono tenta de novo. */
const SYNC_TREE_REMOVAL = /\brmSync\(.*recursive: true/;

describe('FF-75: limpeza de pasta nos testes tenta de novo', () => {
  it('tmux, shell ou git ainda gravando não derrubam o CI com ENOTEMPTY', () => {
    const violations = [path.join(REPO_ROOT, 'packages'), path.join(REPO_ROOT, 'tests')]
      .flatMap((dir) => collectFiles(dir, ['.spec.ts', '.spec.tsx'], false))
      .flatMap((file) =>
        fs
          .readFileSync(file, 'utf-8')
          .split('\n')
          .flatMap((line, at) => ((REMOVAL.test(line) && BARE_CLEANUP.test(line)) || SYNC_TREE_REMOVAL.test(line) ? [`${toRelativeRepoPath(file)}:${at + 1}`] : []))
      );
    expect(violations).toEqual([]);
  });
});

/** De 32768 para cima o Linux dá a porta a qualquer conexão: o Chromium sobe sem controle, e o teste espera à toa. */
const DRAWN_PORT = /39300|PortOffset: async \(\) => [1-9]|\b(?:port: |tabPort\()(?!0\b|[12]\d_\d{3}\b)\d/;

describe('FF-115: navegador de teste em porta que o sistema não sorteia', () => {
  it('`port: 0` ou uma fixa abaixo de 32768 (`tabPort`)', () => {
    const violations = collectFiles(path.join(REPO_ROOT, 'packages'), ['.spec.ts'], false)
      .map((file) => ({ rel: toRelativeRepoPath(file), content: fs.readFileSync(file, 'utf-8') }))
      .filter(({ content }) => /findTestChromium|new BrowserPreviewRegistry/.test(content))
      .flatMap(({ rel, content }) => content.split('\n').flatMap((line, at) => (DRAWN_PORT.test(line) ? [`${rel}:${at + 1}`] : [])));
    expect(violations).toEqual([]);
  });
});
