import { createContext, memo, useContext, type ReactNode } from 'react';
import { Terminal } from 'lucide-react';
import { LanguageFileIcon } from '../../../shared/ui';
import { DraculaCodeBlock } from './DraculaCodeBlock';

const FILE_EXT_REGEX =
  /^(?:\/|\.{0,2}\/)?[a-zA-Z0-9._/-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|mdx|css|scss|sass|less|html|htm|sh|bash|zsh|py|go|rs|yml|yaml|lock|env|gitignore|txt|sql|vue|svelte|java|kt|php|rb|c|h|cpp|cs|swift|toml|xml|svg|ini|cfg|csv|log|conf|dockerfile|prisma|graphql|gql|ejs)(?::L?\d+(?:-L?\d+)?|#L\d+(?:-L?\d+)?)?$/;
const COMMAND_REGEX =
  /^(?:\/[a-zA-Z0-9_-]+(?:\s+.*)?|(?:yarn|npm|npx|git|claude|tmux|env|node|pnpm|bun|bash|tail|cat)\b.*)$/;
const FOLDER_REGEX = /^(?:\/|\.{0,2}\/)?(?:[a-zA-Z0-9._-]+\/)+$/;

/** Quem trata o clique num comando de shell do chat (digitar no terminal da aba). */
const CommandClickContext = createContext<((command: string, execute?: boolean) => void) | undefined>(undefined);

const SHELL_COMMAND_REGEX = /^(?:yarn|npm|npx|git|claude|tmux|env|node|pnpm|bun|bash|tail|cat)\b.*$/;

function CommandChip({ raw }: { readonly raw: string }) {
  const onCommandClick = useContext(CommandClickContext);
  const chipClass =
    'mx-0.5 inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[11px] text-amber-300';
  if (!onCommandClick || !SHELL_COMMAND_REGEX.test(raw.trim())) {
    return <code className={chipClass}>{raw}</code>;
  }
  return (
    <button
      type="button"
      title="Digitar no terminal"
      data-testid="chat-command-chip"
      onClick={() => onCommandClick(raw.trim())}
      className={`${chipClass} cursor-pointer transition-colors hover:bg-amber-500/25`}
    >
      <Terminal size={10} strokeWidth={2} aria-hidden />
      <span>{raw}</span>
    </button>
  );
}

type InlineCodeKind = 'command' | 'file' | 'folder' | 'code';

function classifyInlineCode(text: string): InlineCodeKind {
  const trimmed = text.trim();
  if (COMMAND_REGEX.test(trimmed)) {
    return 'command';
  }
  if (FILE_EXT_REGEX.test(trimmed)) {
    return 'file';
  }
  if (FOLDER_REGEX.test(trimmed)) {
    return 'folder';
  }
  return 'code';
}

function renderInlineCodeChip(
  raw: string,
  key: string,
  onFileClick?: (filePath: string) => void
): ReactNode {
  const kind = classifyInlineCode(raw);
  if (kind === 'command') {
    return <CommandChip key={key} raw={raw} />;
  }
  if (kind === 'file') {
    return (
      <button
        key={key}
        type="button"
        onClick={() => onFileClick?.(raw)}
        className="mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-400/25 bg-sky-500/12 px-1.5 py-0.5 font-mono text-[11px] text-sky-300 transition-colors hover:bg-sky-500/25"
      >
        <LanguageFileIcon name={raw} size={11} />
        <span>{raw}</span>
      </button>
    );
  }
  if (kind === 'folder') {
    return (
      <button
        key={key}
        type="button"
        onClick={() => onFileClick?.(raw)}
        className="mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-purple-400/25 bg-purple-500/12 px-1.5 py-0.5 font-mono text-[11px] text-[#bd93f9] transition-colors hover:bg-purple-500/25"
      >
        <LanguageFileIcon name={raw} isFolder size={11} />
        <span>{raw}</span>
      </button>
    );
  }
  return (
    <code
      key={key}
      className="mx-0.5 rounded bg-[#282a36] px-1.5 py-0.5 font-mono text-[11px] text-[#f8f8f2]"
    >
      {raw}
    </code>
  );
}

const BARE_PATH_REGEX =
  /((?:\.{0,2}\/)?(?:[a-zA-Z0-9_.-]+\/)+[a-zA-Z0-9_.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|mdx|css|scss|sass|less|html|htm|sh|bash|zsh|py|go|rs|yml|yaml|lock|env|gitignore|txt|sql|vue|svelte|java|kt|php|rb|c|h|cpp|cs|swift|toml|xml|svg|ini|cfg|csv|log|conf|dockerfile|prisma|graphql|gql|ejs)(?::L?\d+(?:-L?\d+)?)?)/g;

function linkifyBareFilePaths(
  text: string,
  keyPrefix: string,
  onFileClick?: (filePath: string) => void
): ReactNode[] {
  if (!onFileClick) {
    return [text];
  }
  const nodes: ReactNode[] = [];
  let last = 0;
  let found: RegExpExecArray | null;
  BARE_PATH_REGEX.lastIndex = 0;
  while ((found = BARE_PATH_REGEX.exec(text)) !== null) {
    if (found.index > last) {
      nodes.push(text.slice(last, found.index));
    }
    nodes.push(renderInlineCodeChip(found[0], `${keyPrefix}-f${found.index}`, onFileClick));
    last = found.index + found[0].length;
  }
  if (last < text.length) {
    nodes.push(text.slice(last));
  }
  return nodes;
}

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
