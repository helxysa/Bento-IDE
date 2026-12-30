interface Focusable {
  on(event: 'focus' | 'blur', listener: () => void): unknown;
  focus(): void;
  isDestroyed(): boolean;
}

/**
 * A view que carrega por baixo toma o foco de quem está digitando (electron#42578) e o 35 não tem
 * opção que impeça: quem o tinha recebe de volta. Só com a janela do Bento em foco.
 */
export class FocusGuard {
  private owner: Focusable | null = null;

  public constructor(private readonly windowFocused: () => boolean) {}

  public watch(contents: Focusable, isPreload: () => boolean): void {
    // Dono é quem acabou de perder o foco: quem já o tinha antes de ser observado também vale.
    contents.on('blur', () => {
      if (!isPreload()) {
        this.owner = contents;
      }
    });
    contents.on('focus', () => {
      if (isPreload()) {
        // Dentro do próprio evento o Chromium ainda está trocando o foco.
        setImmediate(() => this.restore());
      }
    });
  }

  private restore(): void {
    if (this.owner && !this.owner.isDestroyed() && this.windowFocused()) {
      this.owner.focus();
    }
  }
}
