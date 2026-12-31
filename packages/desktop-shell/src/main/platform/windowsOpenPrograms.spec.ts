import { type ChildProcess, spawn } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import { isRunning, windowsOnly } from '@bento/test-support';
import { createWindowsOpenPrograms, parseNetstat } from './windowsOpenPrograms';

it('portas por processo: quem escuta não tem ninguém do outro lado, em qualquer idioma; conexão só dentro da máquina', () => {
  const table = parseNetstat(
    [
      '  Proto  Endereço local         Endereço externo       Estado          PID',
      '  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1480',
      '  TCP    127.0.0.1:5173         0.0.0.0:0              ABHÖREN         20',
      '  TCP    [::1]:5173             [::]:0                 À ESCUTA        20',
      '  TCP    127.0.0.1:50000        127.0.0.1:5173         ESTABLISHED     30',
      '  TCP    [::1]:50001            [::1]:3000             ESTABLISHED     30',
      '  TCP    192.168.0.2:50002      1.1.1.1:443            ESTABLISHED     30',
      '  UDP    0.0.0.0:500            *:*                                    40'
    ].join('\r\n')
  );
  expect([...table.listening]).toEqual([[1480, [135]], [20, [5173, 5173]]]);
  expect([...table.connected]).toEqual([[30, [5173, 3000]]]);
});

const opened: ChildProcess[] = [];
afterEach(() => opened.splice(0).forEach((child) => child.kill()));

windowsOnly('a lista de programas e as portas vêm do próprio Windows').it('acha a porta de um servidor e o encerra com os filhos, só se ainda for o mesmo programa', async () => {
  const programs = createWindowsOpenPrograms(process.env);
  const inner = "require('node:net').createServer().listen(0, '127.0.0.1')";
  const parent = spawn(process.execPath, ['-e', `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(inner)}], { stdio: 'ignore', windowsHide: true }); setInterval(() => 0, 1000)`], { stdio: 'ignore', windowsHide: true });
  opened.push(parent);
  const child = await vi.waitFor(async () => {
    const found = (await programs.list()).find((item) => item.ppid === parent.pid && item.ports.length > 0);
    expect(found).toBeDefined();
    return found;
  }, { timeout: 20_000, interval: 200 });
  const mine = (await programs.list()).find((item) => item.pid === parent.pid);
  expect(mine?.executable.toLowerCase()).toBe(process.execPath.toLowerCase());
  const shown = { pid: parent.pid ?? 0, startTime: mine?.startTime ?? 0, name: 'node' };

  expect(await programs.stop([{ ...shown, startTime: shown.startTime - 1 }])).toEqual([]);
  expect(isRunning(shown.pid)).toBe(true);
  expect(await programs.stop([shown])).toEqual([]);
  expect(isRunning(shown.pid)).toBe(false);
  expect(isRunning(child?.pid ?? 0)).toBe(false);
}, 60_000);
