import { describe, expect, it } from 'vitest';
import { canReopenClaude, type ClaudeSessionSnapshot, promptIsEmpty } from './ClaudeReopenPolicy';
import { type ClaudeToolsInventory, planClaudeTools } from './ClaudeTools';

const INVENTORY: ClaudeToolsInventory = {
  plugins: [{ id: 'super@m', entry: { version: '1' }, enabled: true }],
  skills: [{ name: 'handoff', directory: '/u/skills/handoff' }],
  mcps: [{ name: 'gitlab', config: { command: 'gl' } }],
  marketplaces: {},
  warnings: []
};
const EMPTY: ClaudeToolsInventory = { plugins: [], skills: [], mcps: [], marketplaces: {}, warnings: [] };

describe('o que o Claude da aba recebe', () => {
  it('herda tudo; o desligado no projeto sai', () => {
    const all = planClaudeTools(INVENTORY, new Set());
    expect(all.settings).toEqual({ enabledPlugins: { 'super@m': true } });
    expect(all.mcpServers).toEqual({ gitlab: { command: 'gl' } });

    const off = planClaudeTools(INVENTORY, new Set(['plugin:super@m', 'skill:handoff', 'mcp:gitlab']));
    expect(off.settings).toEqual({
      enabledPlugins: { 'super@m': false },
      skillOverrides: { handoff: 'off' },
      permissions: { deny: ['mcp__gitlab'] }
    });
    expect(off.mcpServers).toEqual({});
    expect(off.fingerprint).not.toBe(all.fingerprint);
  });

  it('nada instalado não tem marca', () => {
    expect(planClaudeTools(EMPTY, new Set()).fingerprint).toBe('');
  });
});

describe('quando reabrir sozinho', () => {
  const idle: ClaudeSessionSnapshot = { paneTitle: '✳ Tarefa', lastActivityEpochSec: 100, screen: 'resposta\n│ > \n', hasRunningCommand: false };

  it('só parado, com o campo vazio e sem comando rodando', () => {
    expect(canReopenClaude(idle, 1000)).toBe(true);
    expect(canReopenClaude(idle, 150)).toBe(false);
    expect(canReopenClaude({ ...idle, paneTitle: '⠋ Tarefa' }, 1000)).toBe(false);
    expect(canReopenClaude({ ...idle, hasRunningCommand: true }, 1000)).toBe(false);
    expect(canReopenClaude({ ...idle, screen: `${idle.screen}auto mode on · esc to interrupt` }, 1000)).toBe(false);
    expect(canReopenClaude({ ...idle, lastActivityEpochSec: 0 }, 1000)).toBe(false);
  });

  it('rascunho, menu de permissão e tela desconhecida contam como ocupado; sugestão apagada não', () => {
    expect(promptIsEmpty('❯ ')).toBe(true);
    expect(promptIsEmpty('❯ \u001b[2mrode os testes\u001b[0m')).toBe(true);
    expect(promptIsEmpty('❯ meio escrito')).toBe(false);
    expect(promptIsEmpty('❯ \u001b[38;5;2mrascunho verde')).toBe(false);
    expect(promptIsEmpty('Do you want to proceed?\n❯ 1. Yes\n  2. No')).toBe(false);
    expect(promptIsEmpty('$ ls')).toBe(false);
  });
});
