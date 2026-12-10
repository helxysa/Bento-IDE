const TIMEOUT_MS = 180_000;

export interface ProposalSummary {
  readonly fileName: string;
  readonly added: number;
  readonly removed: number;
  /** Só visualização: um único botão para fechar, nada a aplicar. */
  readonly previewOnly?: boolean;
}

/** Linhas novas e removidas, comparando como conjuntos de linhas (suficiente para o resumo). */
export function summarizeChange(original: string, proposed: string): { added: number; removed: number } {
  const count = (text: string) => {
    const map = new Map<string, number>();
    for (const line of text.split('\n')) {
      map.set(line, (map.get(line) ?? 0) + 1);
    }
    return map;
  };
  const before = count(original);
  const after = count(proposed);
  let added = 0;
  let removed = 0;
  for (const [line, n] of after) {
    added += Math.max(0, n - (before.get(line) ?? 0));
  }
  for (const [line, n] of before) {
    removed += Math.max(0, n - (after.get(line) ?? 0));
  }
  return { added, removed };
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/**
 * Barra de aprovação dentro do editor de diff (no lugar de um diálogo modal). Resolve `true` só
 * em "Aplicar"; "Rejeitar", fechar a aba do diff ou o tempo esgotar resolvem `false`.
 */
export function askInlineApproval(host: HTMLElement, onClosed: (cb: () => void) => void, info: ProposalSummary): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const bar = el('div', 'bento-proposal-bar');
    bar.setAttribute('role', 'alertdialog');
    bar.title = info.previewOnly
      ? `Claude mostrou uma mudança em ${info.fileName} (+${info.added} −${info.removed}). Só visualização.`
      : `Claude propõe alterar ${info.fileName} (+${info.added} −${info.removed}). Nada é gravado até você aplicar (Ctrl+Enter aplica, Esc rejeita).`;
    const reject = el('button', 'bento-proposal-btn', '✕');
    const apply = el('button', 'bento-proposal-btn bento-proposal-btn-primary', '✓');
    reject.setAttribute('aria-label', info.previewOnly ? 'Fechar' : 'Rejeitar');
    apply.setAttribute('aria-label', 'Aceitar');
    reject.title = info.previewOnly ? 'Fechar (Esc)' : 'Rejeitar (Esc)';
    apply.title = 'Aceitar (Ctrl+Enter)';
    const actions = el('div', 'bento-proposal-actions');
    actions.append(reject);
    if (!info.previewOnly) {
      actions.append(apply);
    }
    bar.append(actions);
    host.classList.add('bento-proposal-host');
    host.appendChild(bar);

    const timer = window.setTimeout(() => finish(false), TIMEOUT_MS);
    function finish(result: boolean): void {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      bar.remove();
      host.classList.remove('bento-proposal-host');
      resolve(result);
    }
    const activate = (button: HTMLElement, result: boolean) => {
      // mousedown (não só click): o Monaco pode consumir o clique dentro da zona do editor.
      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        finish(result);
      });
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        finish(result);
      });
    };
    activate(reject, false);
    activate(apply, true);
    const onKey = (event: KeyboardEvent) => {
      const inEditor = host.closest('.monaco-editor')?.contains(event.target as Node) ?? false;
      if (!inEditor) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !info.previewOnly) {
        event.preventDefault();
        finish(true);
      }
    };
    document.addEventListener('keydown', onKey, true);
    onClosed(() => finish(false));
    (info.previewOnly ? reject : apply).focus();
  });
}
