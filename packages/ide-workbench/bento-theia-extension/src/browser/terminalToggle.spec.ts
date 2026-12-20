import { describe, expect, it } from 'vitest';
import { isBottomTerminalId, terminalToggleAction } from './terminalToggle.js';

describe('botão do terminal', () => {
  it('terminal à vista: fecha', () => {
    expect(terminalToggleAction({ expanded: true, currentId: 'terminal-0', terminalIds: ['terminal-0'] })).toBe('collapse');
  });

  it('painel aberto mas vazio (terminal fechado pelo X): abre um terminal novo, não fecha', () => {
    expect(terminalToggleAction({ expanded: true, currentId: null, terminalIds: [] })).toBe('create');
  });

  it('painel fechado com terminal existente: mostra o mesmo terminal', () => {
    expect(terminalToggleAction({ expanded: false, currentId: 'terminal-1', terminalIds: ['terminal-1'] })).toBe('reveal');
  });

  it('painel aberto com outra view à vista: traz o terminal', () => {
    expect(terminalToggleAction({ expanded: true, currentId: 'problems', terminalIds: ['terminal-0'] })).toBe('reveal');
  });
});

describe('o que é terminal no painel de baixo', () => {
  it('só os terminais do Theia; Claude CLI e outras views não', () => {
    expect(isBottomTerminalId('terminal-3')).toBe(true);
    expect(isBottomTerminalId('bento-claude-cli')).toBe(false);
    expect(isBottomTerminalId('problems')).toBe(false);
    expect(isBottomTerminalId('outputView')).toBe(false);
  });
});
