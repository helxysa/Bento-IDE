import { RotateCcw } from 'lucide-react';

/** Reinicia o Claude CLI da aba (nova sessão com a conta e as ferramentas atuais, ex.: bento-browser). */
export function ClaudeRestartButton({ onRestart }: { readonly onRestart: () => void }) {
  return (
    <button
      type="button"
      onClick={onRestart}
      title="Reiniciar o Claude CLI da aba (encerra a conversa atual e abre uma nova com as ferramentas atuais)"
      aria-label="Reiniciar Claude CLI"
      data-testid="restart-claude-cli-button"
      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-zinc-100"
    >
      <RotateCcw size={12} strokeWidth={1.6} />
    </button>
  );
}
