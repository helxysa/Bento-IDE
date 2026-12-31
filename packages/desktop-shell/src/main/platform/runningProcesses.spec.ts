import { type ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testProcessTrees, testRunningProcesses, windowsOnly } from '@bento/test-support';
import { createRunningProcesses, forScreens, splitCommandLine } from './runningProcesses';

describe('linha de comando do Windows em argumentos', () => {
  it('aspas juntam, barra invertida só escapa aspas, e argumento vazio conta', () => {
    expect(splitCommandLine('"C:\\Program Files\\nodejs\\node.exe" C:\\x\\cli.js  --a "b c"')).toEqual(['C:\\Program Files\\nodejs\\node.exe', 'C:\\x\\cli.js', '--a', 'b c']);
    expect(splitCommandLine('claude.exe --settings "{\\"a\\":\\"C:\\\\x\\"}" "" "D:\\pasta com fim\\\\" z')).toEqual(['claude.exe', '--settings', '{"a":"C:\\\\x"}', '', 'D:\\pasta com fim\\', 'z']);
    expect(splitCommandLine('')).toEqual([]);
  });
});

describe('processos em execução', () => {
  it('sistema que não responde é erro, nunca "nada rodando": quem encerra sessão não pode confundir os dois', async () => {
    await expect(createRunningProcesses('win32', { SystemRoot: 'C:\\nao-existe' }).list()).rejects.toThrow('O Windows não disse');
  });

  it('para telas, a resposta serve por 10 s e falha vale como lista vazia', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const read = vi.fn(async (): Promise<never[]> => Promise.reject(new Error('ocupado')));
      const screens = forScreens({ list: read });
      expect(await screens.list()).toEqual([]);
      vi.setSystemTime(Date.now() + 9000);
      await screens.list();
      expect(read).toHaveBeenCalledTimes(1);
      vi.setSystemTime(Date.now() + 2000);
      await screens.list();
      expect(read).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  const opened: ChildProcess[] = [];
  afterEach(() => opened.splice(0).forEach((child) => child.pid && testProcessTrees.kill(child.pid)));

  it('mostra argumentos como foram passados, o executável e quem abriu', async () => {
    const mark = `bento-lista-${process.pid}`;
    const args = ['-e', 'setInterval(() => 0, 1000)', mark, 'com espaço e ação', 'aspas "dentro"', 'C:\\fim\\'];
    const child = spawn(process.execPath, args, { ...testProcessTrees.spawnOptions, stdio: 'ignore' });
    opened.push(child);
    await new Promise((resolve) => child.once('spawn', resolve));
    const found = (await testRunningProcesses.list()).find((item) => item.args.includes(mark));
    expect(found?.pid).toBe(child.pid);
    expect(found?.args.slice(1)).toEqual(args);
    expect((await found?.executable())?.toLowerCase()).toBe(process.execPath.toLowerCase());
    expect((await found?.parent())?.pid).toBe(process.pid);
  }, 20_000);
});

windowsOnly('os módulos do PowerShell instalados na máquina').it('módulo instalado na máquina não atrasa nem muda a leitura: só valem os do próprio Windows', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-modulo-'));
  fs.mkdirSync(path.join(folder, 'Outro'));
  fs.writeFileSync(path.join(folder, 'Outro', 'Outro.psm1'), 'function Get-CimInstance { throw "de outro módulo" }\nfunction ConvertTo-Json { "[]" }\n');
  vi.stubEnv('PSModulePath', folder);
  try {
    // Leitor novo: o dos outros testes ainda responderia com a leitura anterior.
    expect((await createRunningProcesses('win32', process.env).list()).some((item) => item.pid === process.pid)).toBe(true);
  } finally {
    vi.unstubAllEnvs();
    await fs.promises.rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}, 20_000);
