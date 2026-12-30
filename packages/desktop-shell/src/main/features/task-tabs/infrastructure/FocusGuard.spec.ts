import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FocusGuard } from './FocusGuard';

function fake(log: string[], name: string) {
  const listeners: Record<string, () => void> = {};
  const state = { destroyed: false };
  const contents = {
    on: (event: 'focus' | 'blur', handler: () => void) => void (listeners[event] = handler),
    focus: () => void log.push(name),
    isDestroyed: () => state.destroyed
  };
  const emit = (event: 'focus' | 'blur') => {
    listeners[event]?.();
    vi.runAllTimers();
  };
  return { contents, state, gain: () => emit('focus'), lose: () => emit('blur') };
}

function setup() {
  const log: string[] = [];
  const window = { focused: true };
  const guard = new FocusGuard(() => window.focused);
  const editor = fake(log, 'editor');
  const bar = fake(log, 'barra');
  const behind = fake(log, 'de trás');
  let preloading = true;
  guard.watch(editor.contents, () => false);
  guard.watch(bar.contents, () => false);
  guard.watch(behind.contents, () => preloading);
  return { log, window, editor, bar, behind, activate: () => (preloading = false) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('foco durante a pré-carga (electron#42578)', () => {
  it('a view que carrega por baixo devolve o foco a quem o tinha', () => {
    const { log, editor, bar, behind } = setup();
    editor.lose();
    behind.gain();
    behind.lose();
    bar.lose();
    behind.gain();
    expect(log).toEqual(['editor', 'barra']);
  });

  it('depois de ativada ela fica com o foco, e passa a ser a dona dele', () => {
    const { log, editor, behind, activate } = setup();
    editor.lose();
    activate();
    behind.gain();
    expect(log).toEqual([]);
  });

  it('com a pessoa em outro programa, ou o dono fechado, não mexe no foco', () => {
    const { log, window, editor, behind } = setup();
    editor.lose();
    window.focused = false;
    behind.gain();
    window.focused = true;
    editor.state.destroyed = true;
    behind.gain();
    expect(log).toEqual([]);
  });
});
