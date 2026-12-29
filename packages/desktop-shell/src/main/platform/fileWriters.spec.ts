import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeProgram, findTestBash, testFileWriters, windowsOnly } from '@bento/test-support';
import { createFileWriters } from './fileWriters';

const cleanups: Array<() => unknown> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) {
    await cleanup();
  }
});

function tempDir(): string {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bento grava ação-')));
  cleanups.push(() => fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  return dir;
}

describe('quem grava em cada arquivo', { timeout: 30_000 }, () => {
  it('diz a linha do shell de cada um, numa pergunta só; arquivo sem ninguém fica de fora', async () => {
    const bash = (await findTestBash()) ?? '';
    const dir = tempDir();
    const files = ['um', 'dois'].map((name) => path.join(dir, `${name}.output`));
    for (const [index, file] of files.entries()) {
      const fd = fs.openSync(file, 'w');
      const child = spawn(bash, ['-c', `echo marca-${index}; read -r _`], { stdio: ['pipe', fd, fd], windowsHide: true });
      fs.closeSync(fd);
      cleanups.push(() => new Promise((done) => child.once('exit', done) && child.stdin?.end('\n')));
    }
    const idle = path.join(dir, 'parado.output');
    fs.writeFileSync(idle, '');
    await vi.waitFor(async () => expect((await testFileWriters.shellsOf([...files, idle])).size).toBe(2), { timeout: 20_000, interval: 100 });
    const found = await testFileWriters.shellsOf([...files, idle]);
    expect(files.map((file) => /marca-\d/.exec(found.get(file) ?? '')?.[0])).toEqual(['marca-0', 'marca-1']);
    expect(await testFileWriters.shellsOf([])).toEqual(new Map());
  });
});

windowsOnly('no Linux não há ajudante: a resposta vem do /proc').describe('ajudante do Windows que não responde', { timeout: 30_000 }, () => {
  const SILENT = "process.stdin.on('data', () => undefined).on('end', () => process.exit());";

  /** PowerShell falso; `first` é o que ele faz nas primeiras `times` vezes que abre, e nas outras responde. */
  function withHelper(first: string, times = 1) {
    const dir = tempDir();
    const log = path.join(dir, 'aberturas');
    const folder = path.join(dir, 'System32/WindowsPowerShell/v1.0');
    fs.mkdirSync(folder, { recursive: true });
    const answers = `process.stdin.on('data', () => print('{"a.output":"bash -c oi"}')).on('end', () => process.exit());`;
    fakeProgram(path.join(folder, 'powershell'), `fs.appendFileSync(${JSON.stringify(log)}, '1'); if (fs.statSync(${JSON.stringify(log)}).size > ${times}) { ${answers} } else { ${first} }`);
    const writers = createFileWriters('win32', { SystemRoot: dir });
    const opened = () => (fs.existsSync(log) ? fs.statSync(log).size : 0);
    /** Pergunta que abre o ajudante de número `nth` e estoura o prazo sem resposta. */
    const askInVain = async (nth: number) => {
      const late = writers.shellsOf(['a.output']);
      await vi.waitFor(() => expect(opened()).toBe(nth));
      vi.advanceTimersByTime(15_000);
      expect(await late).toEqual(new Map());
    };
    return { writers, opened, askInVain };
  }

  function fakeClock(): void {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    // Um minuto sem pergunta: o ajudante sai e solta a pasta do teste.
    cleanups.push(() => vi.advanceTimersByTime(60_000).useRealTimers());
  }

  it('só demorou: a pergunta seguinte abre outro, e a saída ao vivo volta', async () => {
    const { writers, opened, askInVain } = withHelper(SILENT);
    fakeClock();
    await askInVain(1);
    expect(await writers.shellsOf(['a.output'])).toEqual(new Map([['a.output', 'bash -c oi']]));
    expect(opened()).toBe(2);
  });

  it('nunca responde: espera cada vez mais para abrir outro, sem desistir', async () => {
    const { writers, askInVain } = withHelper(SILENT, 3);
    fakeClock();
    // Sem abrir nada a resposta vazia é imediata; abrindo, ela só viria no fim do prazo.
    const askWhileWaiting = () => Promise.race([writers.shellsOf(['a.output']), new Promise((done) => setImmediate(done, 'abriu outro'))]);
    await askInVain(1);
    await askInVain(2);
    vi.advanceTimersByTime(55_000);
    expect(await askWhileWaiting()).toEqual(new Map());
    vi.advanceTimersByTime(5_000);
    await askInVain(3);
    vi.advanceTimersByTime(115_000);
    expect(await askWhileWaiting()).toEqual(new Map());
    vi.advanceTimersByTime(5_000);
    expect(await writers.shellsOf(['a.output'])).toEqual(new Map([['a.output', 'bash -c oi']]));
  });

  it('a máquina o barra (sai sem responder): não insiste a cada comando', async () => {
    const { writers, opened } = withHelper('process.exit(1);');
    expect(await writers.shellsOf(['a.output'])).toEqual(new Map());
    expect(await writers.shellsOf(['a.output'])).toEqual(new Map());
    expect(opened()).toBe(1);
  });
});
