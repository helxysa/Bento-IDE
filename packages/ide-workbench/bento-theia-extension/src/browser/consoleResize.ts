interface ConsoleTerminal {
  readonly options: { windowsPty?: { readonly backend?: 'conpty' | 'winpty' } };
}

/**
 * O console do Windows redesenha a tela dele ao mudar de tamanho. Ao crescer, o terminal não pode
 * trazer linhas do histórico para a tela, como faz no Linux: esse redesenho as cobriria.
 */
export function followConsoleResize(terminal: ConsoleTerminal, onWindows: boolean): void {
  if (onWindows) {
    terminal.options.windowsPty = { backend: 'conpty' };
  }
}
