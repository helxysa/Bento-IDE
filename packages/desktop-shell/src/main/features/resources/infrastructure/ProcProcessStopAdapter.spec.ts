import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { expect, it } from 'vitest';
import { linuxOnly } from '@bento/test-support';
import { readStat } from './procReader';
import { ProcProcessStopAdapter } from './ProcProcessStopAdapter';

const childrenOf = (pid: number) => fs.readFileSync(`/proc/${pid}/task/${pid}/children`, 'utf8').trim().split(' ').filter(Boolean).map(Number);
const gone = async (pid: number) => ((await readStat(pid))?.startTime ?? 0) === 0 || fs.readFileSync(`/proc/${pid}/stat`, 'utf8').includes(') Z ');

linuxOnly('lê /proc e manda SIGTERM').describe('ProcProcessStopAdapter', { timeout: 20_000 }, () => {
  it('quem ignora o SIGTERM sai pelo SIGKILL sem aviso falso; filho de outra aba não é encerrado', async () => {
    const script = "trap '' TERM; BENTO_TAB_SESSION=bento_b sleep 30 & sleep 30 & wait";
    const parent = spawn('/bin/sh', ['-c', script], { stdio: 'ignore', env: { ...process.env, BENTO_TAB_SESSION: 'bento_a' } });
    const pid = parent.pid ?? 0;
    await expect.poll(() => childrenOf(pid).length).toBe(2);
    const children = childrenOf(pid);
    const isOther = (child: number) => fs.readFileSync(`/proc/${child}/environ`, 'utf8').includes('BENTO_TAB_SESSION=bento_b');
    await expect.poll(() => children.filter(isOther).length).toBe(1);
    const other = children.find(isOther) ?? 0;
    const startTime = (await readStat(pid))?.startTime ?? 0;

    expect(await new ProcProcessStopAdapter().stop([{ pid, startTime, name: 'sh' }])).toEqual([]);
    expect(await gone(pid)).toBe(true);
    expect(await gone(other)).toBe(false);
    process.kill(other, 'SIGKILL');
  });

  it('confere o instante de início e encerra a árvore; pid reaproveitado fica vivo', async () => {
    const parent = spawn('/bin/sh', ['-c', 'sleep 30 & wait'], { stdio: 'ignore' });
    const pid = parent.pid ?? 0;
    await expect.poll(() => childrenOf(pid).length).toBe(1);
    const [child = 0] = childrenOf(pid);
    const startTime = (await readStat(pid))?.startTime ?? 0;
    const adapter = new ProcProcessStopAdapter();

    expect(await adapter.stop([{ pid, startTime: startTime - 1, name: 'sh' }])).toEqual([]);
    expect(await gone(pid)).toBe(false);

    expect(await adapter.stop([{ pid, startTime, name: 'sh' }])).toEqual([]);
    await expect.poll(async () => (await gone(pid)) && (await gone(child))).toBe(true);
  });
});
