import { DEFAULT_TOOLS_SETTINGS } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { buildClaudeCommand } from './claudeCommand';
import { posixScript } from './posixSessionScript';

const scriptOf = (...args: Parameters<typeof buildClaudeCommand>): string => posixScript(buildClaudeCommand(...args));

describe('navegador concorrente negado na subida', () => {
  it('bloqueio ligado: o servidor do Playwright é negado; desligado, --settings nem aparece', () => {
    expect(scriptOf('/usr/bin/claude', null, DEFAULT_TOOLS_SETTINGS)).toContain(`'--settings' '{"deniedMcpServers":[{"serverName":"playwright"}]}'`);
    expect(scriptOf('/usr/bin/claude', null, { ...DEFAULT_TOOLS_SETTINGS, blockCompetingBrowsers: false })).not.toContain('--settings');
  });

  it('soma a negação à que já vier no --settings, sem repetir', () => {
    const command = scriptOf('/usr/bin/claude', null, DEFAULT_TOOLS_SETTINGS, {
      cliSettings: { deniedMcpServers: [{ serverName: 'x' }, { serverName: 'playwright' }] }
    });
    expect(command).toContain('{"deniedMcpServers":[{"serverName":"x"},{"serverName":"playwright"}]}');
  });
});
