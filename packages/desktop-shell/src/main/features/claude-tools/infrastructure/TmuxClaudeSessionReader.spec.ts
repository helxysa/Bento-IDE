import { describe, expect, it } from 'vitest';
import { claudeUnder, parseProcesses } from './TmuxClaudeSessionReader';

describe('processo do Claude na aba', () => {
  const ps = ' 10 1 sh -c x\n 11 10 /usr/bin/claude --resume y\n 12 11 node mcp.js\n';

  it('acha o claude e percebe comando dele rodando', () => {
    expect(claudeUnder(parseProcesses(ps), 10)).toEqual({ busy: false });
    expect(claudeUnder(parseProcesses(`${ps} 13 12 /bin/bash -c source /c/shell-snapshots/s.sh`), 10)).toEqual({ busy: true });
    expect(claudeUnder(parseProcesses(ps), 99)).toBeNull();
  });
});
