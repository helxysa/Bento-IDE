import { Bot } from 'lucide-react';

export interface ClaudeCliToggleButtonProps {
  readonly active: boolean;
  readonly accountLabel: string | null;
  readonly error: string | null;
  readonly onToggle: () => void;
}

/** Alterna o painel do Claude entre o chat e o Claude Code no terminal do Theia. */
export function ClaudeCliToggleButton({
  active,
  accountLabel,
  error,
  onToggle
}: ClaudeCliToggleButtonProps) {
  const tone = error
    ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
    : active
      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
      : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-zinc-100';
  const title = error
    ? error
    : active
      ? `Claude Code no terminal${accountLabel ? ` · conta: ${accountLabel}` : ''}. Clique para voltar ao chat`
      : 'Abrir o Claude Code no terminal (no lugar do chat)';

  return (
    <button
      type="button"
      onClick={onToggle}
      title={title}
      aria-pressed={active}
      data-testid="toggle-claude-cli-button"
      className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${tone}`}
    >
      <Bot size={11} strokeWidth={1.6} />
      <span>CLI</span>
    </button>
  );
}
