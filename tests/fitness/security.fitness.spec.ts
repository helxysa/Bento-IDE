import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

const MAIN_DIR = path.join(REPO_ROOT, 'packages/desktop-shell/src/main');
const PRODUCTION_DIRS = [
  'packages/core-domain/src',
  'packages/desktop-shell/src',
  'packages/ide-workbench/bento-theia-extension/src'
].map((dir) => path.join(REPO_ROOT, dir));

function read(file: string): string {
  return fs.readFileSync(file, 'utf-8');
}

/** Parâmetros `(_event, payload: Tipo) =>` dos handlers de IPC. */
const HANDLER_PARAMS = /\(\s*_?(?:e|event)\b[^,()]*,\s*(\w+)\s*(?::\s*([^)]+?))?\s*\)\s*=>/g;

describe('FF-07: IPC só confia no que validou (zod)', () => {
  it('payload de handler chega como unknown e o arquivo valida com .parse()', () => {
    const files = collectFiles(MAIN_DIR, ['.ts']).filter((file) => file.includes('/ipc/'));
    const violations: string[] = [];
    for (const file of files) {
      const content = read(file);
      const params = [...content.matchAll(HANDLER_PARAMS)];
      for (const [, name, type] of params) {
        if (type?.trim() !== 'unknown') {
          violations.push(`${toRelativeRepoPath(file)}: parâmetro "${name}" precisa ser unknown (é "${type ?? 'sem tipo'}")`);
        }
      }
      if (params.length > 0 && !content.includes('.parse(')) {
        violations.push(`${toRelativeRepoPath(file)}: recebe payload e não valida com zod`);
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('FF-08: nada escuta fora da máquina', () => {
  it('todo listen() e porta de depuração ficam presos a 127.0.0.1', () => {
    const violations: string[] = [];
    for (const file of collectFiles(MAIN_DIR, ['.ts'])) {
      const content = read(file);
      content.split('\n').forEach((line, index) => {
        if (/\.listen\(\s*[^)\s]/.test(line) && !line.includes("'127.0.0.1'")) {
          violations.push(`${toRelativeRepoPath(file)}:${index + 1} listen sem 127.0.0.1`);
        }
      });
      if (content.includes('--remote-debugging-port') && !content.includes('--remote-debugging-address=127.0.0.1')) {
        violations.push(`${toRelativeRepoPath(file)}: porta de depuração sem --remote-debugging-address=127.0.0.1`);
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('FF-09: config e segredos só legíveis pela própria pessoa', () => {
  it('repositórios JSON, cofre e identidade do MCP gravam 0600 em pasta 0700', () => {
    const sensitive = /(JsonFile\w*Repository|Vault\w*|McpIdentity|IdeMcpRuntime)\.ts$/;
    const files = collectFiles(MAIN_DIR, ['.ts']).filter((file) => sensitive.test(file));
    const violations: string[] = [];
    for (const file of files) {
      const content = read(file);
      if (/writeFile/.test(content) && !content.includes('0o600')) {
        violations.push(`${toRelativeRepoPath(file)}: grava arquivo sem mode 0o600`);
      }
      if (/fs\.mkdir|mkdirSync/.test(content) && !content.includes('0o700')) {
        violations.push(`${toRelativeRepoPath(file)}: cria pasta sem mode 0o700`);
      }
    }
    expect(files.length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });
});

describe('FF-10: nenhum segredo ou dado pessoal no código', () => {
  it('sem chave da Anthropic, Bearer fixo ou e-mail pessoal em código de produção', () => {
    const patterns = [/sk-ant-[A-Za-z0-9_-]{8,}/, /Bearer [A-Za-z0-9._-]{20,}/, /[\w.+-]+@(gmail|hotmail|outlook|yahoo)\.com/i];
    const violations: string[] = [];
    for (const file of PRODUCTION_DIRS.flatMap((dir) => collectFiles(dir, ['.ts', '.tsx']))) {
      const content = read(file);
      patterns.filter((pattern) => pattern.test(content)).forEach((pattern) => {
        violations.push(`${toRelativeRepoPath(file)} casa ${pattern}`);
      });
    }
    expect(violations).toEqual([]);
  });
});
