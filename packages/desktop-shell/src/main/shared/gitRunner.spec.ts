import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GIT_BINARY } from '@bento/test-support';
import { createGitRunner } from './gitRunner';

let root = '';

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'bento git ação-'));
  execFileSync(GIT_BINARY, ['-C', root, 'init', '-q', '-b', 'main']);
});

afterEach(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));

describe('createGitRunner', () => {
  it('nome com acento sai como está no disco, não em octal', async () => {
    fs.writeFileSync(path.join(root, 'ação.ts'), 'x\n');
    expect(await createGitRunner(GIT_BINARY)(root, ['status', '--porcelain'])).toBe('?? ação.ts\n');
  });

  it('caminho longo do Windows ligado em toda chamada', async () => {
    expect((await createGitRunner(GIT_BINARY)(root, ['config', 'core.longpaths'])).trim()).toBe('true');
  });

  it('ler o estado não toma a trava do índice: quem roda `git add` ao mesmo tempo não falha', async () => {
    const file = path.join(root, 'a.ts');
    fs.writeFileSync(file, 'x\n');
    execFileSync(GIT_BINARY, ['-C', root, 'add', '.']);
    const index = path.join(root, '.git', 'index');
    const before = fs.readFileSync(index);
    // Só a data muda: um `status` comum travaria e regravaria o índice para anotar a nova.
    fs.utimesSync(file, new Date(0), new Date(0));
    await createGitRunner(GIT_BINARY)(root, ['status', '--porcelain']);
    expect(fs.readFileSync(index).equals(before)).toBe(true);
  });

  it('erro do git sobe com o stderr; saída maior que o limite pedido também falha', async () => {
    const git = createGitRunner(GIT_BINARY);
    await expect(git(root, ['rev-parse', '--verify', 'nao-existe'])).rejects.toMatchObject({ stderr: expect.stringContaining('fatal') });
    await expect(git(root, ['version'], { maxBuffer: 4 })).rejects.toThrow('maxBuffer');
  });
});
