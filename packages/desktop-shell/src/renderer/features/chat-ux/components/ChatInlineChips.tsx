import { createContext, useContext, type ReactNode } from 'react';
import { Terminal } from 'lucide-react';
import { LanguageFileIcon } from '../../../shared/ui';

const FILE_EXT_REGEX =
  /^(?:\/|\.{0,2}\/)?[a-zA-Z0-9._/-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|mdx|css|scss|sass|less|html|htm|sh|bash|zsh|py|go|rs|yml|yaml|lock|env|gitignore|txt|sql|vue|svelte|java|kt|php|rb|c|h|cpp|cs|swift|toml|xml|svg|ini|cfg|csv|log|conf|dockerfile|prisma|graphql|gql|ejs)(?::L?\d+(?:-L?\d+)?|#L\d+(?:-L?\d+)?)?$/;
const COMMAND_REGEX =
  /^(?:\/[a-zA-Z0-9_-]+(?:\s+.*)?|(?:yarn|npm|npx|git|claude|tmux|env|node|pnpm|bun|bash|tail|cat)\b.*)$/;
const FOLDER_REGEX = /^(?:\/|\.{0,2}\/)?(?:[a-zA-Z0-9._-]+\/)+$/;

/** Quem trata o clique num comando de shell do chat (digitar no terminal da aba). */
export const CommandClickContext = createContext<((command: string, execute?: boolean) => void) | undefined>(undefined);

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
      className={`${chipClass} cursor-pointer hover:bg-amber-500/25`}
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

export function renderInlineCodeChip(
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
        className="mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-400/25 bg-sky-500/12 px-1.5 py-0.5 font-mono text-[11px] text-sky-300 hover:bg-sky-500/25"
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
        className="mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-purple-400/25 bg-purple-500/12 px-1.5 py-0.5 font-mono text-[11px] text-[#bd93f9] hover:bg-purple-500/25"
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

export function linkifyBareFilePaths(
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
