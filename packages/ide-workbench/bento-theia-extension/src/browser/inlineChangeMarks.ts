import type * as monacoNs from '@theia/monaco-editor-core';
import * as monaco from '@theia/monaco-editor-core';
import { type LineHunk, lineHunks } from './lineHunks.js';

type CodeEditor = monacoNs.editor.ICodeEditor;

const REFRESH_MS = 250;

function addedDecorations(hunks: readonly LineHunk[]): monacoNs.editor.IModelDeltaDecoration[] {
  return hunks
    .filter((hunk) => hunk.added > 0)
    .map((hunk) => ({
      range: new monaco.Range(hunk.start + 1, 1, hunk.start + hunk.added, 1),
      options: {
        isWholeLine: true,
        className: 'bento-change-added-line',
        linesDecorationsClassName: 'bento-change-added-gutter',
        overviewRuler: { color: 'rgba(80, 250, 123, 0.6)', position: monaco.editor.OverviewRulerLane.Left }
      }
    }));
}

function removedZone(hunk: LineHunk, lineHeight: number): monacoNs.editor.IViewZone {
  const node = document.createElement('div');
  node.className = 'bento-change-removed-zone';
  node.style.lineHeight = `${lineHeight}px`;
  node.textContent = hunk.removed.join('\n');
  return { afterLineNumber: hunk.start, heightInLines: hunk.removed.length, domNode: node, suppressMouseDown: true };
}

/**
 * Verde e vermelho dentro do próprio editor, sem abrir o antes e o depois lado a lado: linhas
 * novas em verde e, logo acima delas, as que saíram em vermelho (só leitura, fora do texto).
 * Acompanha a edição: cada mudança no arquivo recompara com o último commit.
 */
export class InlineChangeMarks {
  private readonly decorations: monacoNs.editor.IEditorDecorationsCollection;
  private zoneIds: string[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly listener: monacoNs.IDisposable;

  public constructor(
    private readonly editor: CodeEditor,
    private readonly base: string
  ) {
    this.decorations = editor.createDecorationsCollection();
    this.listener = editor.onDidChangeModelContent(() => this.schedule());
    this.render();
  }

  public dispose(): void {
    clearTimeout(this.timer);
    this.listener.dispose();
    this.decorations.clear();
    this.setZones([]);
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.render(), REFRESH_MS);
  }

  private render(): void {
    const model = this.editor.getModel();
    if (!model) {
      return;
    }
    const hunks = lineHunks(this.base, model.getValue(monaco.editor.EndOfLinePreference.LF));
    this.decorations.set(addedDecorations(hunks));
    const lineHeight = this.editor.getOption(monaco.editor.EditorOption.lineHeight);
    this.setZones(hunks.filter((hunk) => hunk.removed.length > 0).map((hunk) => removedZone(hunk, lineHeight)));
  }

  private setZones(zones: monacoNs.editor.IViewZone[]): void {
    this.editor.changeViewZones((accessor) => {
      for (const id of this.zoneIds) {
        accessor.removeZone(id);
      }
      this.zoneIds = zones.map((zone) => accessor.addZone(zone));
    });
  }
}
