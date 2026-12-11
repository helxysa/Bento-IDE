import { describe, expect, it } from 'vitest';
import { tabShortcutOf } from './tabShortcuts';

const key = (code: string, mods: Partial<{ alt: boolean; control: boolean; meta: boolean; shift: boolean }> = {}) => ({
  code,
  alt: true,
  control: false,
  meta: false,
  shift: false,
  ...mods
});

describe('atalhos das abas', () => {
  it('Alt+1…9 troca de aba pela posição e Alt+T abre uma nova', () => {
    expect(tabShortcutOf(key('Digit1'))).toEqual({ kind: 'switch', position: 1 });
    expect(tabShortcutOf(key('Digit9'))).toEqual({ kind: 'switch', position: 9 });
    expect(tabShortcutOf(key('KeyT'))).toEqual({ kind: 'new' });
  });

  it('o resto passa direto para o editor e o terminal (Ctrl+B do tmux, Alt+0, Alt+Shift, sem Alt)', () => {
    expect(tabShortcutOf(key('KeyB', { alt: false, control: true }))).toBeNull();
    expect(tabShortcutOf(key('Digit0'))).toBeNull();
    expect(tabShortcutOf(key('Digit1', { shift: true }))).toBeNull();
    expect(tabShortcutOf(key('Digit1', { control: true }))).toBeNull();
    expect(tabShortcutOf(key('Digit1', { alt: false }))).toBeNull();
  });
});
