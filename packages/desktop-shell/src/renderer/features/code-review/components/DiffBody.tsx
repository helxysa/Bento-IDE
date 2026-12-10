import { useMemo, useState } from 'react';
import { type FileDiffDetail } from '@bento/core-domain';
import { FOCUS_RING } from '../../../shared/ui';
import { type InlineDiscussionsState } from '../hooks/useInlineDiscussions';
import { buildDiffSegments, hasNoRealChange } from '../model/diffSegments';
import { DiffLineRow } from './DiffLineRow';

export interface DiffBodyProps {
  readonly fileDiff: FileDiffDetail;
  readonly activeFile: string;
  readonly discussions: InlineDiscussionsState;
  readonly onSendThread?: (prompt: string) => void;
}

const UNREVIEWABLE_TEXT = {
  binary: 'Arquivo binário: sem diff de texto.',
  'too-large': 'Arquivo grande demais para o diff (mais de 512 KB).'
} as const;

/**
 * Diff de um arquivo: todo trecho alterado aberto, com 3 linhas iguais em volta; o resto do
 * contexto fica recolhido em "N linhas sem mudança" (clique abre). Montado por arquivo
 * (`key`), então abre no topo, que já é o primeiro trecho alterado.
 */
export function DiffBody({ fileDiff, activeFile, discussions, onSendThread }: DiffBodyProps) {
  const [openGaps, setOpenGaps] = useState<ReadonlySet<number>>(new Set());
  const segments = useMemo(() => buildDiffSegments(fileDiff.lines), [fileDiff.lines]);
  const { unreviewable } = fileDiff.stat;
  if (unreviewable) {
    return <p className="text-zinc-500">{UNREVIEWABLE_TEXT[unreviewable]}</p>;
  }
  const renderRow = (index: number) => {
    const line = fileDiff.lines[index];
    if (!line) {
      return null;
    }
    const lineNumber = line.newLineNumber ?? line.oldLineNumber ?? index + 1;
    return (
      <DiffLineRow
        key={`${index}-${line.oldLineNumber}-${line.newLineNumber}`}
        line={line}
        lineNumber={lineNumber}
        activeFile={activeFile}
        isComposingHere={discussions.composerTarget?.filePath === activeFile && discussions.composerTarget.rowIndex === index}
        lineThreads={
          line.kind === 'removed'
            ? []
            : discussions.threads.filter((t) => t.anchor.filePath === activeFile && t.anchor.startLine === lineNumber)
        }
        onOpenComposer={() => discussions.openComposer({ filePath: activeFile, lineNumber, rowIndex: index, snippet: line.content })}
        onCancelComposer={discussions.closeComposer}
        onCreateThread={(comment) => discussions.createThread(comment)}
        onResolveThread={discussions.resolveThread}
        onSendThreadToAgent={(thread) => onSendThread?.(discussions.formatSingleThread(thread))}
      />
    );
  };
  return (
    <>
      {hasNoRealChange(fileDiff.lines) ? (
        <p className="mb-2 text-[11px] text-zinc-500">Sem alterações reais (regravado igual ou só fim de linha).</p>
      ) : null}
      {segments.map((segment) => {
        if (segment.kind === 'rows' || openGaps.has(segment.from)) {
          return Array.from({ length: segment.to - segment.from }, (_, offset) => renderRow(segment.from + offset));
        }
        const count = segment.to - segment.from;
        return (
          <button
            key={`gap-${segment.from}`}
            type="button"
            data-testid={`diff-gap-${segment.from}`}
            onClick={() => setOpenGaps((current) => new Set(current).add(segment.from))}
            className={`my-0.5 block min-h-8 w-full cursor-pointer rounded-md px-2 text-left font-sans text-[11px] text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300 ${FOCUS_RING}`}
          >
            ⋯ {count} {count === 1 ? 'linha sem mudança' : 'linhas sem mudança'}
          </button>
        );
      })}
    </>
  );
}
