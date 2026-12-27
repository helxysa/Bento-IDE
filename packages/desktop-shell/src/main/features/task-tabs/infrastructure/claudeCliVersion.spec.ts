import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { testPrograms } from '@bento/test-support';
import { cliCapabilities, isOlderVersion, parseClaudeVersion, readClaudeVersion } from './claudeCliVersion';

describe('versão mínima do Claude Code', () => {
  it('lê a versão da saída do --version e compara número a número', () => {
    expect(parseClaudeVersion('2.1.354 (Claude Code)\n')).toBe('2.1.354');
    expect(parseClaudeVersion('erro')).toBeNull();
    expect(isOlderVersion('2.1.99', '2.1.353')).toBe(true);
    expect(isOlderVersion('2.2.0', '2.1.353')).toBe(false);
    expect(isOlderVersion('2.1.353', '2.1.353')).toBe(false);
  });

  it('em dia: regras por parâmetro; antiga: sem regras e com aviso; desconhecida: sem regras e sem aviso', () => {
    expect(cliCapabilities('2.1.354')).toEqual({ paramRules: true, outdated: null });
    expect(cliCapabilities('2.1.352')).toEqual({ paramRules: false, outdated: '2.1.352' });
    expect(cliCapabilities(null)).toEqual({ paramRules: false, outdated: null });
  });

  it('script do npm abre pelo caminho completo do Node; sem Node na máquina, dá null', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-claude-node-'));
    const [first, second] = ['um.js', 'dois.js'].map((name) => path.join(dir, name)) as [string, string];
    [first, second].forEach((file) => fs.writeFileSync(file, "console.log('2.1.100')"));
    const asked: string[] = [];
    const find = async (name: string): Promise<string> => (asked.push(name), process.execPath);
    expect(await readClaudeVersion({ find }, first)).toBe('2.1.100');
    expect(asked).toEqual(['node']);
    expect(await readClaudeVersion({ find: async () => null }, second)).toBeNull();
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it('roda o binário de verdade; binário que falha dá null', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-claude-version-'));
    const fake = path.join(dir, 'cli.js');
    fs.writeFileSync(fake, "console.log('2.1.360 (Claude Code)')");
    const broken = path.join(dir, 'quebrado.js');
    fs.writeFileSync(broken, "console.log('2.1.360'); process.exit(3)");
    expect(await readClaudeVersion(testPrograms, fake)).toBe('2.1.360');
    expect(await readClaudeVersion(testPrograms, process.execPath)).toBe(process.versions.node);
    expect(await readClaudeVersion(testPrograms, broken)).toBeNull();
    expect(await readClaudeVersion(testPrograms, path.join(dir, 'nao-existe'))).toBeNull();
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
});
