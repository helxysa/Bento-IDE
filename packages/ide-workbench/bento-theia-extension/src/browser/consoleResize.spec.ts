import { Terminal } from '@xterm/headless';
import { describe, expect, it } from 'vitest';
import { followConsoleResize } from './consoleResize.js';

const numbered = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, index) => `linha ${from + index}`);

/** Histórico depois de crescer de 5 para 8 linhas e de o console redesenhar a tela dele. */
async function historyAfterGrowing(onWindows: boolean): Promise<string[]> {
  const terminal = new Terminal({ cols: 40, rows: 5, allowProposedApi: true });
  const write = (text: string): Promise<void> => new Promise((done) => terminal.write(text, done));
  followConsoleResize(terminal, onWindows);
  await write(numbered(1, 20).join('\r\n'));
  terminal.resize(40, 8);
  if (onWindows) {
    await write(`\x1b[H${numbered(16, 20).join('\r\n')}`);
  }
  const { active } = terminal.buffer;
  return Array.from({ length: active.length }, (_, row) => active.getLine(row)?.translateToString(true) ?? '').filter((line) => line !== '');
}

describe('terminal do editor e o console do Windows', () => {
  it('ao crescer, o redesenho do console não cobre linhas do histórico', async () => {
    expect(await historyAfterGrowing(true)).toEqual(numbered(1, 20));
  });

  it('no Linux nada muda: o terminal cresce mostrando o histórico', async () => {
    expect(await historyAfterGrowing(false)).toEqual(numbered(1, 20));
  });
});
