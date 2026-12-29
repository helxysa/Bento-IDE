import { useCoverView } from '../../../shared/ui';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { dismissOfferForSession, shouldOfferInstall, skillsNoticeToShow } from '../model/skillsView';
import { type ProjectSkillsState } from './useProjectSkills';

export interface SkillsPopupsOptions {
  readonly claudeOpen: boolean;
  readonly onReopenClaude: () => void;
}

/**
 * O que abre pelo chip Skills: o painel, a pergunta de instalar (projeto sem nenhuma ou com skill nova, não
 * dispensada nesta sessão) e o "Reabrir o Claude" depois de instalar com o Claude aberto. Nada abre sozinho: o
 * chip só marca que há aviso (R87).
 */
export function useSkillsPopups(state: ProjectSkillsState, options: SkillsPopupsOptions) {
  const { claudeOpen, onReopenClaude } = options;
  const [panelOpen, setPanelOpen] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const closePanel = useCallback(() => setPanelOpen(false), []);
  /** Projeto para o qual a pessoa pediu o aviso: trocar de projeto não o leva junto. */
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const projectId = state.skills?.projectId ?? null;
  const offerPending = shouldOfferInstall(state.skills);
  const reopenPending = state.changed && claudeOpen;
  const shown = skillsNoticeToShow({ asked: askedFor !== null && askedFor === projectId, panelOpen, offerPending, reopenPending });
  useCoverView(panelOpen || shown !== null);

  // Mudou sem Claude aberto: o próximo Claude já nasce com as skills, nada a reabrir.
  const { changed, clearChanged, skills } = state;
  useEffect(() => {
    if (changed && !claudeOpen) {
      clearChanged();
    }
  }, [changed, claudeOpen, clearChanged]);

  useEffect(() => {
    if (!panelOpen) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && closePanel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, closePanel]);

  const hasNotice = offerPending || reopenPending;
  return {
    panelOpen,
    /** Há aviso esperando: o chip ganha a bolinha. */
    hasNotice,
    togglePanel: () => {
      if (hasNotice && !panelOpen) {
        setAskedFor(shown ? null : projectId);
        return;
      }
      setPanelOpen(!panelOpen);
    },
    closePanel,
    offer: shown === 'offer',
    reopen: shown === 'reopen',
    reopenPending,
    later: () => {
      if (skills) {
        dismissOfferForSession(skills.projectId);
      }
      rerender();
    },
    reopenClaude: () => {
      clearChanged();
      setPanelOpen(false);
      onReopenClaude();
    }
  };
}
