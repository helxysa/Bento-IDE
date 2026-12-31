import { useEffect } from 'react';
import { type ClaudeAccountDto, type TaskTabDto } from '@bento/core-domain';
import { type ClaudeTerminalModeState, useClaudeTerminalMode } from './useClaudeTerminalMode';

export interface ClaudePanelLayoutOptions {
  readonly activeTab: TaskTabDto | null | undefined;
  readonly chatOpen: boolean;
  readonly widthPx: number;
  /** Largura que o painel de servidores ocupa à direita. */
  readonly serversPx: number;
  readonly setRightInset: (widthPx: number) => Promise<void>;
  readonly accounts: ReadonlyArray<ClaudeAccountDto>;
  readonly activeAccountId: string | null;
}

export interface ClaudePanelState extends ClaudeTerminalModeState {
  /** Conta ativa agora (a que o chat e os próximos terminais usam). */
  readonly activeAccountLabel: string | null;
  /** O terminal aberto foi iniciado com outra conta que não a ativa agora. */
  readonly accountMismatch: boolean;
  /** O chat some quando o terminal do Claude ocupa a direita. */
  readonly chatSlotHidden: boolean;
}

/** O Theia só abre espaço à direita para o chat quando ele está visível; o terminal tem o próprio painel. */
export function resolveRightInset(chatOpen: boolean, terminalMode: boolean, widthPx: number, serversPx: number): number {
  return (chatOpen && !terminalMode ? widthPx : 0) + serversPx;
}

/** Modo do painel do Claude (chat ou terminal), espaço reservado à direita e conta ativa. */
export function useClaudePanelLayout(options: ClaudePanelLayoutOptions): ClaudePanelState {
  const { activeTab, chatOpen, widthPx, serversPx, setRightInset, accounts, activeAccountId } = options;
  const claudeCli = useClaudeTerminalMode(activeTab);
  const { terminalMode, accountLabel } = claudeCli;

  useEffect(() => {
    void setRightInset(resolveRightInset(chatOpen, terminalMode, widthPx, serversPx));
  }, [chatOpen, terminalMode, widthPx, serversPx, setRightInset]);

  const activeAccountLabel = accounts.find((account) => account.id === activeAccountId)?.label ?? null;
  const accountMismatch =
    terminalMode && accountLabel !== null && activeAccountLabel !== null && accountLabel !== activeAccountLabel;
  return { ...claudeCli, activeAccountLabel, accountMismatch, chatSlotHidden: terminalMode };
}
