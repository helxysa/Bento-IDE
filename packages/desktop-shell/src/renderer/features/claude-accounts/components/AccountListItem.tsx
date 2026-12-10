import { KeyRound, LogIn, ShieldCheck, Star } from 'lucide-react';
import { type ClaudeAccountDto } from '@bento/core-domain';
import { IconCloseButton, PillButton } from '../../../shared/ui';

export interface AccountListItemProps {
  readonly account: ClaudeAccountDto;
  readonly isConnected: boolean;
  readonly isWorkspaceDefault: boolean;
  readonly showWorkspaceDefaultToggle: boolean;
  readonly onToggleWorkspaceDefault: () => void;
  readonly onLaunchLogin: () => void;
  readonly onRequestRemove: () => void;
}

function ConnectionStatusBadge({
  label,
  isConnected
}: {
  readonly label: string;
  readonly isConnected: boolean;
}) {
  const pillStyle = isConnected
    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
    : 'border-amber-500/25 bg-amber-500/10 text-amber-300';
  const dotStyle = isConnected ? 'bg-emerald-400' : 'bg-amber-400';

  return (
    <span
      data-testid={`account-status-${label}`}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${pillStyle}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
      {isConnected ? 'Conectada' : 'Aguardando login'}
    </span>
  );
}

export function AccountListItem({
  account,
  isConnected,
  isWorkspaceDefault,
  showWorkspaceDefaultToggle,
  onToggleWorkspaceDefault,
  onLaunchLogin,
  onRequestRemove
}: AccountListItemProps) {
  const isOAuth = account.authKind === 'oauth_cli';

  return (
    <li
      data-testid={`claude-account-item-${account.label}`}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {isOAuth ? (
            <ShieldCheck size={14} strokeWidth={1.6} className="shrink-0 text-emerald-400" />
          ) : (
            <KeyRound size={14} strokeWidth={1.6} className="shrink-0 text-amber-400" />
          )}
          <span className="truncate text-xs font-semibold text-zinc-100">{account.label}</span>
          <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
            {isOAuth ? 'OAuth CLI' : 'API Token'}
          </span>
          <ConnectionStatusBadge label={account.label} isConnected={isConnected} />
        </div>
        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
          {isOAuth ? account.configDir : 'Criptografado no cofre seguro (Keyring)'}
        </p>
      </div>

      <div className="flex items-center gap-1.5">
        {isOAuth ? (
          <PillButton
            variant="ghost"
            onClick={onLaunchLogin}
            data-testid={`login-account-${account.label}`}
            className="px-2.5 py-1 text-[11px]"
          >
            <LogIn size={12} strokeWidth={1.6} />
            <span>Login</span>
          </PillButton>
        ) : null}

        {showWorkspaceDefaultToggle ? (
          <PillButton
            variant={isWorkspaceDefault ? 'primary' : 'secondary'}
            onClick={onToggleWorkspaceDefault}
            data-testid={`default-account-${account.label}`}
            className="px-2.5 py-1 text-[11px]"
          >
            <Star size={12} strokeWidth={1.6} />
            <span>{isWorkspaceDefault ? 'Padrão' : 'Definir padrão'}</span>
          </PillButton>
        ) : null}

        <IconCloseButton
          size="sm"
          label={`Remover conta ${account.label}`}
          testId={`remove-account-${account.label}`}
          onClick={onRequestRemove}
        />
      </div>
    </li>
  );
}
