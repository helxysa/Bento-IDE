import { describe, expect, it } from 'vitest';
import { claudeUnder, parseProcesses } from './TmuxClaudeSessionReader';

describe('processo do Claude na aba', () => {
  const ps = ' 10 1 sh -c x\n 11 10 /usr/bin/claude --resume y\n 12 11 node mcp.js\n';

  it('acha o claude e percebe comando dele rodando', () => {
    expect(claudeUnder(parseProcesses(ps), 10)).toEqual({ busy: false, projectBrowser: false, denialPassed: false });
    expect(claudeUnder(parseProcesses(`${ps} 13 12 /bin/bash -c source /c/shell-snapshots/s.sh`), 10)).toEqual({ busy: true, projectBrowser: false, denialPassed: false });
    expect(claudeUnder(parseProcesses(ps), 99)).toBeNull();
  });

  it('fora do AppImage o bento-browser é o cli do @playwright/mcp: o --cdp-endpoint o distingue', () => {
    expect(claudeUnder(parseProcesses(`${ps} 13 11 node /r/node_modules/@playwright/mcp/cli.js --cdp-endpoint http://127.0.0.1:1`), 10)?.projectBrowser).toBe(false);
  });

  it('sabe se o Claude nasceu já com a negação', () => {
    const denied = ' 10 1 sh -c x\n 11 10 /usr/bin/claude --settings {"deniedMcpServers":[{"serverName":"playwright"}]}\n';
    expect(claudeUnder(parseProcesses(denied), 10)?.denialPassed).toBe(true);
  });

  it('percebe o Playwright do projeto embaixo do Claude; o bento-browser não conta', () => {
    const own = `${ps} 13 11 /app/bento-ide /c/mcp/bento-browser-mcp.cjs --cdp-endpoint http://127.0.0.1:1`;
    expect(claudeUnder(parseProcesses(own), 10)?.projectBrowser).toBe(false);
    expect(claudeUnder(parseProcesses(`${own}\n 14 11 npm exec @playwright/mcp@latest --browser chromium`), 10)?.projectBrowser).toBe(true);
    expect(claudeUnder(parseProcesses(`${own}\n 14 11 node /n/.bin/playwright-mcp`), 10)?.projectBrowser).toBe(true);
  });
});
