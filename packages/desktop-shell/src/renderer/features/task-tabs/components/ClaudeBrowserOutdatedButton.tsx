import { RefreshCw } from 'lucide-react';
import { type ClaudePanelState } from '../hooks/useClaudePanelLayout';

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

/**
 * O Bento foi atualizado com este Claude aberto (sobreviveu no tmux): ele guarda a lista de ferramentas
 * do bento-ide de quando abriu e não vê as novas. Reabrir na mesma conversa resolve; nunca é automático
 * (o Claude pode estar no meio de uma tarefa).
 */
export function ClaudeToolsOutdatedButton({ version, onReopen }: { readonly version: string; readonly onReopen: () => void }) {
  const opened = version === 'anterior' ? 'numa versão anterior do Bento' : `no Bento v${version}`;
  return (
    <button
      type="button"
      onClick={onReopen}
      data-testid="claude-tools-outdated-button"
      title={`Este Claude abriu ${opened} e não vê as ferramentas novas do bento-ide. Reabre o Claude na mesma conversa (--resume).`}
      className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20"
    >
      <RefreshCw size={11} strokeWidth={1.6} />
      <span>Ferramentas novas · reabrir Claude</span>
    </button>
  );
}

/** Um botão só de reabrir (navegador parado vence ferramentas novas); com outra conta, o ↺ da conta já resolve. */
export function ClaudeReopenNotices({ claudeCli }: { readonly claudeCli: ClaudePanelState }) {
  if (!claudeCli.terminalMode || claudeCli.accountMismatch) {
    return null;
  }
  if (claudeCli.browserOutdated) {
    return <ClaudeBrowserOutdatedButton onReopen={claudeCli.reopenTerminalKeepingConversation} />;
  }
  return claudeCli.toolsOutdated ? <ClaudeToolsOutdatedButton version={claudeCli.toolsOutdated} onReopen={claudeCli.reopenTerminalKeepingConversation} /> : null;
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
