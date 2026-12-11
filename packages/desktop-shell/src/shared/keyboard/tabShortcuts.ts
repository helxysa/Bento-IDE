/** Atalho de aba: Alt+1…9 vai para a aba na posição; Alt+T abre uma aba nova. */
export type TabShortcut = { readonly kind: 'switch'; readonly position: number } | { readonly kind: 'new' };

/** Tecla pressionada, no formato comum ao `before-input-event` do Electron e ao `KeyboardEvent`. */
export interface PressedKey {
  readonly code: string;
  readonly alt: boolean;
  readonly control: boolean;
  readonly meta: boolean;
  readonly shift: boolean;
}

/** Pelo `code` (posição física): vale em qualquer layout de teclado. Ctrl+B fica com o tmux e o Theia. */
export function tabShortcutOf(key: PressedKey): TabShortcut | null {
  if (!key.alt || key.control || key.meta || key.shift) {
    return null;
  }
  if (key.code === 'KeyT') {
    return { kind: 'new' };
  }
  const digit = /^Digit([1-9])$/.exec(key.code)?.[1];
  return digit ? { kind: 'switch', position: Number(digit) } : null;
}
