import { describe, expect, it } from 'vitest';
import { commandTerminalId, isCommandTerminalId } from './commandMirror.js';
import { isBottomTerminalId } from './terminalToggle.js';

describe('terminais de comando do Claude', () => {
  it('ficam no painel de baixo como terminais e se distinguem dos comuns', () => {
    const id = commandTerminalId('bento_proj_1_ab12_cmd3');
    expect(isBottomTerminalId(id)).toBe(true);
    expect(isCommandTerminalId(id)).toBe(true);
    expect(isCommandTerminalId('terminal-0')).toBe(false);
  });
});
