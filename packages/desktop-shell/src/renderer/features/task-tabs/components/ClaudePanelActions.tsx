import { AgentBoardButton, type AgentBoardButtonProps } from '../../agents';
import { useAppUpdate } from '../../app-release';
import { ClaudeToolsButton } from '../../claude-tools';
import { BrowserButton } from '../../browser-preview';
import { ProjectSkillsButton } from '../../project-skills';
import { useToolsSettings } from '../../tools-settings';
import { type ClaudePanelState } from '../hooks/useClaudePanelLayout';
import { ClaudeAccountIndicator } from './ClaudeAccountIndicator';
import { ClaudeCliOutdatedNotice } from './ClaudeCliOutdatedNotice';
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
  // Versão nova do Bento: só o ↺ do Claude avisa (R75); reabre na aba ativa.
  const appUpdate = useAppUpdate(activeTabId);
  // Com o Quadro aberto a view está coberta: fecha antes, para o que foi pedido aparecer.
  const overBoard = (action: () => void) => () => {
    if (board.open) {
      board.onToggle();
    }
    action();
  };
  const toggleCli = () => {
    // Do Quadro, o clique sempre mostra o CLI, nunca desliga um que estava escondido atrás dele.
    claudeCli.setTerminalMode(board.open || !claudeCli.terminalMode);
  };
  const toggleChat = () => {
    // Do Quadro, um chat que já estava aberto só precisa voltar à vista.
    if (board.open && chat.open && !claudeCli.terminalMode) {
      return;
    }
    const wasCli = claudeCli.terminalMode;
    // Também com o botão apagado (falha, `exit`): o Chat é o desligar do CLI (R86).
    claudeCli.setTerminalMode(false);
    if (wasCli) {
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
      <ClaudeCliOutdatedNotice terminalMode={claudeCli.terminalMode} version={claudeCli.claudeOutdated} />
      <IdeTabActionButtons
        chatOpen={chat.open && !claudeCli.terminalMode}
        onToggleTerminal={overBoard(onToggleTerminal)}
        onToggleChat={overBoard(toggleChat)}
      />
      {browserEnabled ? <BrowserButton onOpen={overBoard(onOpenBrowser)} tabId={activeTabId} /> : null}
      <AgentsButton onOpen={onOpenAgents} />
      <ResourcesButton onOpen={onOpenResources} />
      <ProjectSkillsButton
        tabId={activeTabId}
        claudeOpen={claudeCli.terminalMode}
        onReopenClaude={claudeCli.reopenTerminalKeepingConversation}
      />
      <ClaudeToolsButton
        tabId={activeTabId}
        claudeOpen={claudeCli.terminalMode}
        onReopenClaude={claudeCli.reopenTerminalKeepingConversation}
      />
      <AgentBoardButton open={board.open} onToggle={board.onToggle} />
      <ClaudeCliToggleButton
        active={claudeCli.terminalMode}
        accountLabel={claudeCli.accountLabel}
        error={claudeCli.error}
        onToggle={overBoard(toggleCli)}
      />
      {claudeCli.terminalMode && !claudeCli.accountMismatch ? <ClaudeRestartButton claudeCli={claudeCli} appUpdate={appUpdate} /> : null}
    </>
  );
}
