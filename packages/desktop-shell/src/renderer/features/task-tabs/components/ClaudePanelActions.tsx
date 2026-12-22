import { AgentBoardButton, type AgentBoardButtonProps } from '../../agents';
import { BrowserButton } from '../../browser-preview';
import { useToolsSettings } from '../../tools-settings';
import { type ClaudePanelState } from '../hooks/useClaudePanelLayout';
import { ClaudeAccountIndicator } from './ClaudeAccountIndicator';
import { ClaudeBrowserOutdatedButton, ClaudeCliOutdatedNotice } from './ClaudeBrowserOutdatedButton';
import { AgentsButton } from './AgentsButton';
import { ResourcesButton } from './ResourcesButton';
import { ClaudeCliToggleButton } from './ClaudeCliToggleButton';
import { ClaudeRestartButton } from './ClaudeRestartButton';
import { IdeTabActionButtons } from './IdeTabActionButtons';

export interface ClaudePanelActionsProps {
  readonly chat: { readonly open: boolean; readonly openChat: () => void; readonly closeChat: () => void };
  readonly claudeCli: ClaudePanelState;
  readonly onToggleTerminal: () => void;
  readonly onOpenAgents: () => void;
  readonly onOpenResources: () => void;
  readonly onOpenBrowser: () => void;
  /** Aba ativa (bolinha do globo). */
  readonly activeTabId: string | null;
  readonly board: AgentBoardButtonProps;
}

/** Botões Terminal (ícone), CLI e, se o chat estiver ligado, Chat da barra de abas. O chat só é aberto/fechado, nunca alterado. */
export function ClaudePanelActions({ chat, claudeCli, onToggleTerminal, onOpenAgents, onOpenResources, onOpenBrowser, activeTabId, board }: ClaudePanelActionsProps) {
  // Tela "Ferramentas": navegador desligado esconde o globo.
  const browserEnabled = useToolsSettings().settings?.browserEnabled !== false;
  const toggleChat = () => {
    if (claudeCli.terminalMode) {
      claudeCli.setTerminalMode(false);
      chat.openChat();
      return;
    }
    return chat.open ? chat.closeChat() : chat.openChat();
  };

  return (
    <>
      <ClaudeAccountIndicator
        activeAccountLabel={claudeCli.activeAccountLabel}
        terminalAccountLabel={claudeCli.accountLabel}
        mismatch={claudeCli.accountMismatch}
        onRestart={claudeCli.restartTerminal}
      />
      {claudeCli.terminalMode && claudeCli.browserOutdated && !claudeCli.accountMismatch ? (
        <ClaudeBrowserOutdatedButton onReopen={claudeCli.reopenTerminalKeepingConversation} />
      ) : null}
      <ClaudeCliOutdatedNotice terminalMode={claudeCli.terminalMode} version={claudeCli.claudeOutdated} />
      <IdeTabActionButtons
        chatOpen={chat.open && !claudeCli.terminalMode}
        onToggleTerminal={onToggleTerminal}
        onToggleChat={toggleChat}
      />
      {browserEnabled ? <BrowserButton onOpen={onOpenBrowser} tabId={activeTabId} /> : null}
      <AgentsButton onOpen={onOpenAgents} />
      <ResourcesButton onOpen={onOpenResources} />
      <AgentBoardButton open={board.open} onToggle={board.onToggle} />
      <ClaudeCliToggleButton
        active={claudeCli.terminalMode}
        accountLabel={claudeCli.accountLabel}
        error={claudeCli.error}
        onToggle={() => claudeCli.setTerminalMode(!claudeCli.terminalMode)}
      />
      {claudeCli.terminalMode && !claudeCli.accountMismatch ? <ClaudeRestartButton onRestart={claudeCli.restartTerminal} /> : null}
    </>
  );
}
