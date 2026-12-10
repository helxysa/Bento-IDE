import type { EditorWidget } from '@theia/editor/lib/browser/editor-widget';
import { MonacoEditor } from '@theia/monaco/lib/browser/monaco-editor';
import * as monaco from '@theia/monaco-editor-core';
import { changedBlock } from './proposalBlock.js';

/**
 * Mostra a proposta dentro do próprio editor do arquivo, sem mexer no conteúdo: linhas que
 * serão trocadas ficam em vermelho e as novas aparecem em verde logo abaixo. Devolve o elemento
 * para a barra de aprovação e a função que remove tudo.
 */
export interface InlineProposal {
  /** Elemento dentro da zona verde, onde a barra de aprovação deve entrar. */
  readonly host: HTMLElement;
  readonly clear: () => void;
}

export function showInlineProposal(widget: EditorWidget, original: string, proposed: string): InlineProposal {
  const editor = widget.editor;
  if (!(editor instanceof MonacoEditor)) {
    return { host: widget.node, clear: () => undefined };
  }
  const control = editor.getControl();
  const block = changedBlock(original, proposed);
  const first = block.start + 1;
  const decorations = control.createDecorationsCollection(
    block.removed > 0
      ? [{
          range: new monaco.Range(first, 1, first + block.removed - 1, 1),
          options: { isWholeLine: true, className: 'bento-proposal-removed-line' }
        }]
      : []
  );
  let zoneId: string | undefined;
  const lineHeight = control.getOption(monaco.editor.EditorOption.lineHeight);
  const node = document.createElement('div');
  node.className = 'bento-proposal-added-zone';
  node.style.lineHeight = `${lineHeight}px`;
  const text = document.createElement('span');
  text.className = 'bento-proposal-added-text';
  text.textContent = block.added.join('\n');
  node.append(text);
  control.changeViewZones((accessor) => {
    zoneId = accessor.addZone({
      afterLineNumber: first + block.removed - 1,
      heightInLines: Math.max(1, block.added.length),
      domNode: node,
      suppressMouseDown: true
    });
  });
  control.revealLineInCenterIfOutsideViewport(first);
  const clear = () => {
    decorations.clear();
    if (zoneId !== undefined) {
      const id = zoneId;
      control.changeViewZones((accessor) => accessor.removeZone(id));
    }
  };
  return { host: node, clear };
}
