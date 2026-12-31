import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { descendantsOf, terminateProcesses } from '../../../shared/processTree';
import { ProcTabProcessScanner } from './ProcTabProcessScanner';

const execFileAsync = promisify(execFile);
const TMUX = '/usr/bin/tmux';
const TAB = 'bento_scan_1';

/** Pai que recria o filho que escuta: encerrar só o filho não adianta. */
const PARENT = `
const { spawn } = require('node:child_process');
const child = "require('node:net').createServer().listen(0, '127.0.0.1')";
const run = () => spawn(process.execPath, ['-e', child], { stdio: 'ignore' }).on('exit', () => setTimeout(run, 50));
run();
`;

describe.skipIf(!fs.existsSync(TMUX))('ProcTabProcessScanner com tmux real', { timeout: 30_000 }, () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bento-scan-')));
  const socket = path.join(dir, 'tmux.sock');
  const scanner = new ProcTabProcessScanner(socket, path.join(dir, 'browser'));
  afterAll(async () => {
    const left = (await scanner.scan([TAB])).byTab.get(TAB) ?? [];
    await terminateProcesses(await treeOf(left.map((item) => item.pid)));
    await execFileAsync(TMUX, ['-S', socket, 'kill-server']).catch(() => undefined);
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  async function treeOf(pids: number[]): Promise<number[]> {
    const { stdout } = await execFileAsync('/bin/ps', ['-eo', 'pid=,ppid=']);
    return descendantsOf(stdout, pids);
  }

  it('sem servidor tmux não é falha', async () => {
    expect(await scanner.scan([TAB])).toMatchObject({ ok: true, closed: [], unidentified: [] });
  });

  it('acha o servidor solto a partir do pai e, encerrada a árvore, nada volta', async () => {
    const script = path.join(dir, 'parent.js');
    fs.writeFileSync(script, PARENT);
    const command = `setsid -f ${process.execPath} ${script}; sleep 60`;
    await execFileAsync(TMUX, ['-S', socket, 'new-session', '-d', '-s', TAB, '-c', dir, '-e', `BENTO_TAB_SESSION=${TAB}`, command]);
    const items = async () => (await scanner.scan([TAB])).byTab.get(TAB) ?? [];
    await expect.poll(async () => (await items())[0]?.ports.length ?? 0, { timeout: 15_000, interval: 200 }).toBeGreaterThan(0);
    const [item, ...others] = await items();
    expect(others).toEqual([]);
    expect(item).toMatchObject({ detached: true, folder: dir, usedBy: [], launch: { argv: [process.execPath, script], executable: fs.realpathSync(process.execPath), folder: dir } });
    expect((await scanner.scan([])).closed).toHaveLength(1);
    await terminateProcesses(await treeOf([item?.pid ?? 0]));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await items()).toEqual([]);
  });
});
