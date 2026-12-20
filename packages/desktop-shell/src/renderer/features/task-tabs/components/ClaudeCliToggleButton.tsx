import { Bot } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';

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
  const tone = error ? 'danger' : active ? 'success' : 'idle';
  const title = error
    ? error
    : active
      ? `Claude Code no terminal${accountLabel ? ` · conta: ${accountLabel}` : ''}. Clique para voltar ao chat`
      : 'Abrir o Claude Code no terminal (no lugar do chat)';

  return (
    <ToolbarButton
      icon={<Bot size={12} strokeWidth={1.6} />}
      label="CLI"
      title={title}
      onClick={onToggle}
      active={active}
      tone={tone}
      testId="toggle-claude-cli-button"
    />
  );
}
