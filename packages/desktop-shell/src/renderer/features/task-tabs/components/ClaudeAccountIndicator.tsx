import { RefreshCw, UserRound } from 'lucide-react';
import { BAR_SEGMENT, ToolbarButton } from '../../../shared/ui';

export interface ClaudeAccountIndicatorProps {
  readonly activeAccountLabel: string | null;
  /** Conta com que o terminal aberto foi iniciado, quando difere da ativa. */
  readonly terminalAccountLabel: string | null;
  readonly mismatch: boolean;
  readonly onRestart: () => void;
}

/** Mostra a conta ativa. Se o terminal aberto usa outra, avisa e oferece reiniciar (nunca reinicia sozinho). */
export function ClaudeAccountIndicator({
  activeAccountLabel,
  terminalAccountLabel,
  mismatch,
  onRestart
}: ClaudeAccountIndicatorProps) {
  if (!activeAccountLabel) {
    return null;
  }
  return (
    <>
      <span
        data-testid="active-claude-account"
        title="Conta do Claude ativa (usada pelo chat e por novos terminais)"
        className={`${BAR_SEGMENT} text-zinc-500`}
      >
        <UserRound size={12} strokeWidth={1.6} />
        <span className="max-w-[110px] truncate">{activeAccountLabel}</span>
      </span>
      {mismatch ? (
        <ToolbarButton
          icon={<RefreshCw size={12} strokeWidth={1.6} />}
          label={`Terminal usa "${terminalAccountLabel ?? ''}" · reiniciar`}
          title={`O terminal aberto usa a conta "${terminalAccountLabel ?? ''}". Reiniciar encerra a sessão atual do Claude e abre outra com "${activeAccountLabel}".`}
          onClick={onRestart}
          tone="warning"
          testId="restart-claude-terminal-button"
        />
      ) : null}
    </>
  );
}
