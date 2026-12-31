import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { descendantsOf, terminateProcesses } from './processTree';

describe('descendantsOf', () => {
  it('devolve a raiz e todos os descendentes, sem os de outra árvore', () => {
    const ps = ['  10     1', '  11    10', '  12    11', '  13    10', '  20     1', '  21    20', ''].join('\n');
    expect(descendantsOf(ps, [10]).sort()).toEqual([10, 11, 12, 13]);
    expect(descendantsOf(ps, [20, 21])).toEqual([20, 21]);
    expect(descendantsOf('', [5])).toEqual([5]);
  });
});

describe('terminateProcesses', () => {
  it('mata com SIGKILL quem ignora SIGTERM e não falha em pid que já saiu', async () => {
    const stubborn = spawn('sh', ['-c', "trap '' TERM; while :; do sleep 0.1; done"], { stdio: 'ignore' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const pid = stubborn.pid as number;
    const exited = new Promise((resolve) => stubborn.once('exit', resolve));
    await terminateProcesses([pid, 999_999], 300);
    await exited;
    expect(() => process.kill(pid, 0)).toThrow();
  });
});
