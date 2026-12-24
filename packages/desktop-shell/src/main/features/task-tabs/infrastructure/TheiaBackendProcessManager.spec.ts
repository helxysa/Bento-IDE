import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findBackendEntry, theiaBackendArgs } from './TheiaBackendProcessManager';

const dirs: string[] = [];

function theiaDir(files: ReadonlyArray<string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-theia-'));
  dirs.push(dir);
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), '');
  }
  return dir;
}

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

describe('findBackendEntry', () => {
  it('em dev prefere src-gen (usa o node_modules do repositório)', () => {
    const dir = theiaDir(['src-gen/backend/main.js', 'lib/backend/main.js']);
    expect(findBackendEntry(dir)).toBe(path.join(dir, 'src-gen', 'backend', 'main.js'));
  });

  it('no executável usa o lib/ empacotado', () => {
    const dir = theiaDir(['lib/backend/main.js']);
    expect(findBackendEntry(dir)).toBe(path.join(dir, 'lib', 'backend', 'main.js'));
  });

  it('sem build do Theia explica o que rodar', () => {
    expect(() => findBackendEntry(theiaDir([]))).toThrow(/yarn build:ide/);
  });
});

describe('theiaBackendArgs', () => {
  it('escuta só em 127.0.0.1 e carrega as extensões embutidas de <app>/plugins', () => {
    expect(theiaBackendArgs('/app/lib/backend/main.js', 4100, '/app')).toEqual([
      '/app/lib/backend/main.js',
      '--hostname=127.0.0.1',
      '--port=4100',
      '--plugins=local-dir:/app/plugins'
    ]);
  });
});
