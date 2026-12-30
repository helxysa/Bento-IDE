import { useProjectSkills } from '../hooks/useProjectSkills';
import { useSkillsPopups } from '../hooks/useSkillsPopups';
import { chipStateOf, newSkillsOf } from '../model/skillsView';
import { SkillsChip } from './SkillsChip';
import { SkillsPanel } from './SkillsPanel';
import { ReopenClaudeOffer, SkillsOffer } from './SkillsPopovers';

export interface ProjectSkillsButtonProps {
  /** Aba ativa: o main acha o projeto por ela. */
  readonly tabId: string | null;
  /** O Claude está aberto no painel da aba (o reabrir mantém a conversa, `--resume`). */
  readonly claudeOpen: boolean;
  readonly onReopenClaude: () => void;
}

/** Chip "Skills" + pergunta ao abrir um projeto sem elas + painel com instalar, atualizar e remover. */
export function ProjectSkillsButton({ tabId, claudeOpen, onReopenClaude }: ProjectSkillsButtonProps) {
  const state = useProjectSkills(tabId);
  const popups = useSkillsPopups(state, { claudeOpen, onReopenClaude });
  return (
    <div className="relative flex h-full shrink-0">
      <SkillsChip state={popups.hasNotice ? 'attention' : chipStateOf(state.skills)} open={popups.panelOpen} onClick={popups.togglePanel} />
      {popups.offer ? (
        <SkillsOffer
          newSkills={newSkillsOf(state.skills)}
          busy={state.pending !== null}
          error={state.error}
          onInstall={() => state.install(null)}
          onLater={popups.later}
          onNever={state.decline}
        />
      ) : null}
      {popups.reopen ? <ReopenClaudeOffer onReopen={popups.reopenClaude} onDismiss={state.clearChanged} /> : null}
      {popups.panelOpen ? (
        <SkillsPanel
          skills={state.skills}
          error={state.error}
          pending={state.pending}
          onClose={popups.closePanel}
          onInstall={state.install}
          onRemove={state.remove}
          onReopenClaude={popups.reopenPending ? popups.reopenClaude : null}
        />
      ) : null}
    </div>
  );
}
