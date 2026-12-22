import { describe, expect, it } from 'vitest';
import { guardTerminalRendering, type TerminalInternals } from './terminalWebgl.js';

function fakeTerminal() {
  const calls = { disposed: 0, refreshed: [] as Array<[number, number]> };
  let lost: (() => void) | null = null;
  const widget: TerminalInternals = {
    webglAddon: {
      onContextLoss: (listener) => {
        lost = listener;
        return { dispose: () => undefined };
      },
      dispose: () => void (calls.disposed += 1)
    },
    term: { rows: 30, refresh: (start, end) => void calls.refreshed.push([start, end]) }
  };
  return { widget, calls, loseContext: () => lost?.() };
}

describe('desenho dos terminais (WebGL)', () => {
  it('terminal de comando nasce sem WebGL e redesenha no DOM', () => {
    const { widget, calls } = fakeTerminal();
    guardTerminalRendering(widget, true);
    expect(widget.webglAddon).toBeUndefined();
    expect(calls).toEqual({ disposed: 1, refreshed: [[0, 29]] });
  });

  it('terminal comum fica no WebGL; se perder o contexto, volta ao DOM em vez de ficar branco', () => {
    const { widget, calls, loseContext } = fakeTerminal();
    guardTerminalRendering(widget, false);
    expect(calls.disposed).toBe(0);
    loseContext();
    expect(widget.webglAddon).toBeUndefined();
    expect(calls).toEqual({ disposed: 1, refreshed: [[0, 29]] });
  });
});
