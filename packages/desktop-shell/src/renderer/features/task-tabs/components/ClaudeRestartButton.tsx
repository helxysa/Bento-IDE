import { RotateCcw } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';

/** Reinicia o Claude CLI da aba (nova sessão com a conta e as ferramentas atuais, ex.: bento-browser). */
export function ClaudeRestartButton({ onRestart }: { readonly onRestart: () => void }) {
  return (
    <ToolbarButton
      icon={<RotateCcw size={12} strokeWidth={1.6} />}
      title="Reiniciar o Claude CLI da aba (encerra a conversa atual e abre uma nova com as ferramentas atuais)"
      onClick={onRestart}
      testId="restart-claude-cli-button"
    />
  );
}
