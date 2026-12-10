import { memo, type ReactNode, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';

const SHELL_LANGUAGES = new Set(['bash', 'sh', 'shell', 'zsh', 'fish', 'console']);

/** Tira o prompt `$ ` e as linhas de comentário/vazias: sobra só o que o shell deve executar. */
export function toRunnableCommand(code: string): string {
  return code
    .split('\n')
    .map((line) => line.replace(/^\s*\$\s+/, '').trimEnd())
    .filter((line) => line.trim().length > 0 && !line.trim().startsWith('#'))
    .join('\n');
}

const DRACULA_TOKEN_REGEX =
  /(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:import|export|from|const|let|var|function|return|async|await|if|else|for|while|class|interface|type|extends|implements|new|try|catch|throw|public|private|readonly|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/g;

function colorForToken(token: string): string {
  if (token.startsWith('//') || token.startsWith('#')) {
    return 'text-[#6272a4] italic';
  }
  if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
    return 'text-[#f1fa8c]';
  }
  if (/^\d/.test(token)) {
    return 'text-[#bd93f9]';
  }
  return 'text-[#ff79c6]';
}

function highlightLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  DRACULA_TOKEN_REGEX.lastIndex = 0;

  while ((match = DRACULA_TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    nodes.push(
      <span key={`${match.index}-${token}`} className={colorForToken(token)}>
        {token}
      </span>
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export interface DraculaCodeBlockProps {
  readonly language: string;
  readonly code: string;
  /** Se houver, blocos de shell ganham o botão Executar. */
  readonly onRun?: (command: string) => void;
}

export const DraculaCodeBlock = memo(function DraculaCodeBlock({
  language,
  code,
  onRun
}: DraculaCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const lines = code.replace(/\n$/, '').split('\n');

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-[#44475a]/70 bg-[#282a36]">
      <div className="flex items-center justify-between border-b border-[#44475a]/60 bg-[#21222c] px-3 py-1">
        <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#bd93f9]">
          {language || 'code'}
        </span>
        <div className="flex items-center gap-1">
        {onRun && SHELL_LANGUAGES.has(language.toLowerCase()) ? (
          <button
            type="button"
            data-testid="chat-run-block-button"
            title="Executar no terminal da aba"
            onClick={() => onRun(toRunnableCommand(code))}
            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#50fa7b] transition-colors hover:bg-[#44475a]/50"
          >
            <Play size={10} fill="currentColor" />
            <span>Executar</span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#6272a4] transition-colors hover:bg-[#44475a]/50 hover:text-[#f8f8f2]"
        >
          {copied ? <Check size={11} className="text-[#50fa7b]" /> : <Copy size={11} />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-[#f8f8f2]">
        {lines.map((line, index) => (
          <div key={index} className="min-h-[1.25em]">
            {highlightLine(line)}
          </div>
        ))}
      </pre>
    </div>
  );
});
