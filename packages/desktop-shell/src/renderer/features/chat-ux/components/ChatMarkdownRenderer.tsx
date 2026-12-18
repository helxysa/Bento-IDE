import { memo, type ReactNode } from 'react';
import { CommandClickContext, linkifyBareFilePaths, renderInlineCodeChip } from './ChatInlineChips';
import { DraculaCodeBlock } from './DraculaCodeBlock';

function renderInlineMarkdown(
  text: string,
  onFileClick?: (filePath: string) => void
): ReactNode[] {
  const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...linkifyBareFilePaths(text.slice(lastIndex, match.index), `p-${lastIndex}`, onFileClick));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(renderInlineCodeChip(token.slice(1, -1), `c-${match.index}`, onFileClick));
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${match.index}`} className="font-semibold text-zinc-100">
          {token.slice(2, -2)}
        </strong>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(...linkifyBareFilePaths(text.slice(lastIndex), `p-${lastIndex}`, onFileClick));
  }
  return parts;
}

function renderTextSegment(
  segment: string,
  keyPrefix: string,
  onFileClick?: (filePath: string) => void
): ReactNode[] {
  return segment.split('\n').map((line, index) => {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      return <div key={`${keyPrefix}-sp-${index}`} className="h-1.5" />;
    }
    if (trimmed.startsWith('### ') || trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      const title = trimmed.replace(/^#{1,3}\s+/, '');
      return (
        <h4 key={`${keyPrefix}-h-${index}`} className="mt-2 text-xs font-semibold text-zinc-100">
          {renderInlineMarkdown(title, onFileClick)}
        </h4>
      );
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const item = trimmed.replace(/^[-*]\s+/, '');
      return (
        <div key={`${keyPrefix}-li-${index}`} className="flex items-start gap-2 pl-1">
          {/* A caixa tem a altura de uma linha de texto: o ponto fica no centro da 1ª linha. */}
          <span aria-hidden className="flex h-[1lh] shrink-0 items-center">
            <span className="h-[3px] w-[3px] rounded-full bg-zinc-500" />
          </span>
          <span className="min-w-0 flex-1">{renderInlineMarkdown(item, onFileClick)}</span>
        </div>
      );
    }
    return (
      <p key={`${keyPrefix}-p-${index}`}>{renderInlineMarkdown(line, onFileClick)}</p>
    );
  });
}

export interface ChatMarkdownRendererProps {
  readonly content: string;
  readonly onFileClick?: (filePath: string) => void;
  readonly onCommandClick?: (command: string, execute?: boolean) => void;
}

export const ChatMarkdownRenderer = memo(function ChatMarkdownRenderer({
  content,
  onFileClick,
  onCommandClick
}: ChatMarkdownRendererProps) {
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const blocks: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockIndex = 0;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      blocks.push(
        ...renderTextSegment(content.slice(lastIndex, match.index), `t-${blockIndex}`, onFileClick)
      );
    }
    blocks.push(
      <DraculaCodeBlock
        key={`code-${blockIndex}`}
        language={match[1] ?? ''}
        code={match[2] ?? ''}
        {...(onCommandClick ? { onRun: (command: string) => onCommandClick(command, true) } : {})}
      />
    );
    lastIndex = match.index + match[0].length;
    blockIndex += 1;
  }

  if (lastIndex < content.length) {
    blocks.push(
      ...renderTextSegment(content.slice(lastIndex), `t-${blockIndex}`, onFileClick)
    );
  }

  return (
    <CommandClickContext.Provider value={onCommandClick}>
      <div className="space-y-1 px-1 text-xs leading-relaxed text-zinc-300">{blocks}</div>
    </CommandClickContext.Provider>
  );
});
