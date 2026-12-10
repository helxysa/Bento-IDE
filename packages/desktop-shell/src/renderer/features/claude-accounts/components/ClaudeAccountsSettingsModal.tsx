import { useState } from 'react';
import { type ClaudeAccountDto } from '@bento/core-domain';
import { ConfirmDialog, IconCloseButton } from '../../../shared/ui';
import { type ClaudeAccountsControllerState } from '../hooks/useClaudeAccountsController';
import { AccountListItem } from './AccountListItem';
import { AddClaudeAccountForm } from './AddClaudeAccountForm';

export interface ClaudeAccountsSettingsModalProps {
  readonly open: boolean;
  readonly workspaceId?: string;
  readonly workspaceName?: string;
  readonly controller: ClaudeAccountsControllerState;
  readonly onClose: () => void;
}

export function ClaudeAccountsSettingsModal({
  open,
  workspaceId,
  workspaceName,
  controller,
  onClose
}: ClaudeAccountsSettingsModalProps) {
  const [pendingRemove, setPendingRemove] = useState<ClaudeAccountDto | null>(null);

  if (!open) {
    return null;
  }

  const defaultAccountId = workspaceId ? controller.workspaceDefaults[workspaceId] ?? null : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="claude-accounts-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#1e2026] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div>
            <h2 id="claude-accounts-modal-title" className="text-sm font-semibold text-zinc-100">
              Contas Claude Code
            </h2>
            <p className="text-[11px] text-zinc-400">
              {workspaceName
                ? `Perfis OAuth isolados e API Tokens • Workspace: ${workspaceName}`
                : 'Mantenha múltiplas contas OAuth (CLAUDE_CONFIG_DIR) e API Tokens conectados.'}
            </p>
          </div>
          <IconCloseButton label="Fechar modal de contas" onClick={onClose} />
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {controller.notice ? (
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-300">
              {controller.notice}
            </div>
          ) : null}

          <AddClaudeAccountForm
            onRegisterOAuth={controller.registerOAuth}
            onRegisterToken={controller.registerToken}
          />

          <div>
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Contas conectadas ({controller.accounts.length})
            </h3>
            {controller.accounts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-5 text-center text-xs text-zinc-500">
                Nenhuma conta Claude cadastrada ainda.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {controller.accounts.map((account) => {
                  const isDefault = workspaceId !== undefined && defaultAccountId === account.id;
                  const isConnected = controller.connectedAccountIds.includes(account.id);
                  return (
                    <AccountListItem
                      key={account.id}
                      account={account}
                      isConnected={isConnected}
                      isWorkspaceDefault={isDefault}
                      showWorkspaceDefaultToggle={workspaceId !== undefined}
                      onToggleWorkspaceDefault={() => {
                        if (workspaceId) {
                          void controller.setWorkspaceDefault(
                            workspaceId,
                            isDefault ? null : account.id
                          );
                        }
                      }}
                      onLaunchLogin={() => void controller.launchLogin(account.id)}
                      onRequestRemove={() => setPendingRemove(account)}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingRemove !== null}
        title={pendingRemove ? `Remover conta "${pendingRemove.label}"?` : ''}
        description="A conta será desvinculada da Bento IDE e sua chave armazenada no cofre seguro será apagada."
        confirmLabel="Remover conta"
        onConfirm={() => {
          if (pendingRemove) {
            const targetId = pendingRemove.id;
            setPendingRemove(null);
            void controller.removeAccount(targetId);
          }
        }}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}
