import { describe, expect, it } from 'vitest';
import { isNarrow, terminalCommand } from './panelRoom';

describe('painel de servidores: espaço e terminal', () => {
  it('abre por cima quando a área sem o chat não cabe 760 + painel', () => {
    expect(isNarrow(1696, 420, 280)).toBe(false);
    expect(isNarrow(876, 0, 280)).toBe(true);
    expect(isNarrow(1200, 420, 280)).toBe(true);
  });

  it('quem saiu sozinho mostra a saída guardada; o resto só vai para a pasta', () => {
    expect(terminalCommand({ id: 'abc', folder: "/p/a'b", reason: 'saiu com código 1' })).toBe("tmux capture-pane -p -S -200 -t '=bentosrv_abc:'");
    expect(terminalCommand({ id: 'abc', folder: "/p/a'b", reason: 'não escutou em 20 s' })).toBe(`cd '/p/a'\\''b'`);
  });
});
