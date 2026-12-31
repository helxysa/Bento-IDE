import { describe, expect, it } from 'vitest';
import { isNarrow, panelInset, terminalCommand } from './panelRoom';

describe('painel de servidores: espaço e terminal', () => {
  it('janela estreita, ou sem sobrar editor e CLI, abre por cima', () => {
    expect(isNarrow({ windowPx: 920, leftPx: 28, takenPx: 0 })).toBe(true);
    expect(isNarrow({ windowPx: 1280, leftPx: 224, takenPx: 0 })).toBe(false);
    expect(isNarrow({ windowPx: 1280, leftPx: 224, takenPx: 420 })).toBe(true);
    expect(isNarrow({ windowPx: 1099, leftPx: 28, takenPx: 0 })).toBe(true);
  });

  it('aberto ao lado pede 224 à direita; fechado ou por cima, a tira de 28', () => {
    expect([panelInset(true, false), panelInset(false, false), panelInset(true, true), panelInset(false, true)]).toEqual([224, 28, 28, 28]);
  });

  it('quem saiu sozinho mostra a saída guardada; o resto só vai para a pasta', () => {
    expect(terminalCommand({ id: 'abc', folder: "/p/a'b", reason: 'saiu com código 1' })).toBe("tmux capture-pane -p -S -200 -t '=bentosrv_abc:'");
    expect(terminalCommand({ id: 'abc', folder: "/p/a'b", reason: 'não escutou em 20 s' })).toBe(`cd '/p/a'\\''b'`);
  });
});
