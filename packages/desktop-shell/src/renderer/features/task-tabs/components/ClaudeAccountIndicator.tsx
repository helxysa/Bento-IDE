import { RefreshCw, UserRound } from 'lucide-react';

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
        className="inline-flex h-6 items-center gap-1 rounded-md border border-white/[0.08] px-2 text-[11px] text-zinc-400"
      >
        <UserRound size={11} strokeWidth={1.6} />
        <span className="max-w-[110px] truncate">{activeAccountLabel}</span>
      </span>
      {mismatch ? (
        <button
          type="button"
          onClick={onRestart}
          data-testid="restart-claude-terminal-button"
          title={`O terminal aberto usa a conta "${terminalAccountLabel}". Reiniciar encerra a sessão atual do Claude e abre outra com "${activeAccountLabel}".`}
          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 text-[11px] font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
        >
          <RefreshCw size={11} strokeWidth={1.6} />
          <span>Terminal usa &quot;{terminalAccountLabel}&quot; · reiniciar</span>
        </button>
      ) : null}
    </>
  );
}
