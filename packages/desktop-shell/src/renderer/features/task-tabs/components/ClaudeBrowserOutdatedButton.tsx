import { RefreshCw } from 'lucide-react';

/**
 * O Bento foi atualizado com este Claude aberto e o navegador dele (bento-browser) ficou sem os
 * arquivos: cai na primeira chamada e não religa. Reabrir na mesma conversa resolve; nunca é automático.
 */
export function ClaudeBrowserOutdatedButton({ onReopen }: { readonly onReopen: () => void }) {
  return (
    <button
      type="button"
      onClick={onReopen}
      data-testid="claude-browser-outdated-button"
      title="Este Claude abriu antes da atualização do Bento e o navegador dele parou de funcionar. Reabre o Claude na mesma conversa (--continue)."
      className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20"
    >
      <RefreshCw size={11} strokeWidth={1.6} />
      <span>Navegador do Claude parou · reabrir</span>
    </button>
  );
}

/** Claude Code mais velho que o mínimo do Bento: funciona, mas sem parte das proteções e economias. */
export function ClaudeCliOutdatedNotice({ terminalMode, version }: { readonly terminalMode: boolean; readonly version: string | null }) {
  if (!terminalMode || version === null) {
    return null;
  }
  return (
    <span
      data-testid="claude-cli-outdated"
      title={`Claude Code ${version} é anterior à ${MIN_CLAUDE_VERSION_LABEL}: o Bento funciona, mas sem os bloqueios de prints caros e com o MCP que não volta sozinho quando o Bento reinicia. Atualize com: claude update`}
      className="inline-flex h-6 items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 text-[11px] font-medium text-amber-300"
    >
      Claude Code {version} · atualize
    </span>
  );
}

const MIN_CLAUDE_VERSION_LABEL = '2.1.353';
