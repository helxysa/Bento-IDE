import { useEffect, useState } from 'react';
import { Blocks } from 'lucide-react';
import { ToolbarButton, useCoverView } from '../../../shared/ui';
import { useClaudeTools } from '../hooks/useClaudeTools';
import { ClaudeToolsPanel } from './ClaudeToolsPanel';

export interface ClaudeToolsButtonProps {
  readonly tabId: string | null;
  readonly claudeOpen: boolean;
  readonly onReopenClaude: () => void;
}

/** Chip "Extensões" da barra: bolinha quando algo não aplicou ou o Claude da aba está atrasado. */
export function ClaudeToolsButton({ tabId, claudeOpen, onReopenClaude }: ClaudeToolsButtonProps) {
  const [open, setOpen] = useState(false);
  const { tools, error, toggle } = useClaudeTools(tabId, open);
  useCoverView(open);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const attention = tools !== null && (tools.claudeOutdated || tools.warnings.length > 0);
  const reopen = () => {
    setOpen(false);
    onReopenClaude();
  };
  return (
    <div className="relative flex h-full shrink-0">
      <ToolbarButton
        icon={<Blocks size={12} strokeWidth={1.6} />}
        label="Extensões"
        title="Plugins, skills e MCPs do Claude neste projeto"
        onClick={() => setOpen(!open)}
        testId="open-claude-tools-button"
        active={open}
        badge={attention ? <span data-testid="claude-tools-dot" aria-hidden="true" className="absolute right-1.5 top-2 h-1.5 w-1.5 rounded-full bg-violet-300" /> : null}
      />
      {open ? <ClaudeToolsPanel tools={tools} error={error} onToggle={toggle} onClose={() => setOpen(false)} onReopenClaude={claudeOpen ? reopen : null} /> : null}
    </div>
  );
}
