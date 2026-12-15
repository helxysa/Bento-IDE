import { describe, expect, it } from 'vitest';
import { FORMAT_DOCUMENT_KEYBINDING } from './formatKeybinding.js';

describe('atalho de formatar documento', () => {
  it('Shift+Alt+F formata, só com o editor em foco e editável', () => {
    expect(FORMAT_DOCUMENT_KEYBINDING).toEqual({
      command: 'editor.action.formatDocument',
      keybinding: 'shift+alt+f',
      when: 'editorTextFocus && !editorReadonly'
    });
  });
});
