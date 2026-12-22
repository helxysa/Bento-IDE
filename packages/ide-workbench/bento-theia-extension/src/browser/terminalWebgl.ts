/**
 * O Theia liga o WebGL em todo terminal e não trata a perda de contexto: o Chromium mantém só ~16
 * contextos e derruba o mais antigo (em geral o do Claude), que fica em branco até recarregar.
 * Aqui: terminal de comando nasce sem WebGL (não gasta contexto) e todo terminal que perder o
 * contexto volta ao desenho comum (DOM) e redesenha, em vez de ficar branco.
 */

interface WebglAddonLike {
  readonly onContextLoss: (listener: () => void) => { dispose(): void };
  dispose(): void;
}

interface XtermLike {
  readonly rows: number;
  refresh(start: number, end: number): void;
}

/** Campos privados do `TerminalWidgetImpl` do Theia 1.77 (`webglAddon`, `term`). */
export interface TerminalInternals {
  webglAddon?: WebglAddonLike | undefined;
  readonly term?: XtermLike | undefined;
}

function dropWebgl(widget: TerminalInternals): void {
  const addon = widget.webglAddon;
  if (!addon) {
    return;
  }
  // Sem o addon, o próprio dispose do Theia não o descarta de novo.
  widget.webglAddon = undefined;
  try {
    addon.dispose();
  } catch {
    // Addon já descartado: o terminal segue no DOM.
  }
  const term = widget.term;
  term?.refresh(0, Math.max(0, term.rows - 1));
}

/** `withoutWebgl`: desenha já no DOM (terminais de comando, que podem ser muitos). */
export function guardTerminalRendering(widget: TerminalInternals, withoutWebgl: boolean): void {
  if (withoutWebgl) {
    dropWebgl(widget);
    return;
  }
  widget.webglAddon?.onContextLoss(() => {
    console.warn('[bento] terminal perdeu o contexto WebGL; voltando ao desenho comum');
    dropWebgl(widget);
  });
}
