import { Puzzle } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';
import { type SkillsChipState } from '../model/skillsView';

const TITLES: Readonly<Record<SkillsChipState, string>> = {
  ok: 'Skills do Bento instaladas e em dia neste projeto',
  attention: 'Skills do Bento: falta instalar ou há atualização',
  unknown: 'Skills do Bento neste projeto'
};

/** Chip "Skills" da barra: verde com tudo em dia, bolinha quando falta algo ou há atualização. */
export function SkillsChip({ state, open, onClick }: { readonly state: SkillsChipState; readonly open: boolean; readonly onClick: () => void }) {
  return (
    <ToolbarButton
      icon={<Puzzle size={12} strokeWidth={1.6} />}
      label="Skills"
      title={TITLES[state]}
      onClick={onClick}
      testId="open-skills-button"
      active={open}
      {...(state === 'ok' && !open ? { tone: 'success' as const } : {})}
      badge={
        state === 'attention' ? (
          <span data-testid="skills-attention-dot" aria-hidden="true" className="absolute right-1.5 top-2 h-1.5 w-1.5 rounded-full bg-violet-300" />
        ) : null
      }
    />
  );
}
