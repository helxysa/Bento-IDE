/**
 * Shift+Alt+F formata o documento também no Linux (lá o padrão do Theia/VS Code é Ctrl+Shift+I,
 * que continua valendo). Quem formata é o Prettier embutido: o do projeto, ou o da extensão.
 */
export const FORMAT_DOCUMENT_KEYBINDING = {
  command: 'editor.action.formatDocument',
  keybinding: 'shift+alt+f',
  when: 'editorTextFocus && !editorReadonly'
} as const;
