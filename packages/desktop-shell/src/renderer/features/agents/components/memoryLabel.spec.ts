import { describe, expect, it } from 'vitest';
import { formatMemory, memoryHint } from './memoryLabel';

const MB = 1024 ** 2;

describe('memoryLabel', () => {
  it('mostra MB até 1 GB e GB com vírgula acima', () => {
    expect(formatMemory(820 * MB)).toBe('820 MB');
    expect(formatMemory(1.45 * 1024 * MB)).toBe('1,4 GB');
  });

  it('a dica separa as partes, pula as zeradas e diz quando o editor está fechado', () => {
    const memory = { tabId: 'a', claude: 512 * MB, browser: 0, terminal: 10 * MB, commandTerminals: 3 * MB, commandTerminalCount: 2, detached: 0, total: 525 * MB, view: null, all: 525 * MB };
    expect(memoryHint(memory)).toBe('Memória: Claude e MCPs 512 MB · Terminal 10 MB · 2 terminais de comando 3 MB · Editor fechado');
    expect(memoryHint({ ...memory, detached: 7 * MB })).toContain('Soltos 7 MB');
  });
});
