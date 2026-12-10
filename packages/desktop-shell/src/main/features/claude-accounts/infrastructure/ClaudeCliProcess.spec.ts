import { describe, expect, it } from 'vitest';
import { defaultExecClaude } from './ClaudeCliProcess';

describe('defaultExecClaude', () => {
  it('entrega ao callback a última linha mesmo sem quebra de linha final', async () => {
    const lines: string[] = [];
    await defaultExecClaude({
      binaryPath: process.execPath,
      args: ['-e', "process.stdout.write('primeira\\nultima-sem-quebra')"],
      cwd: process.cwd(),
      env: {},
      onStdoutLine: (line) => lines.push(line)
    });
    expect(lines).toEqual(['primeira', 'ultima-sem-quebra']);
  });
});
