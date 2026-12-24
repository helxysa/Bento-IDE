import { useCallback, useEffect, useReducer, useState } from 'react';
import { dismissOfferForSession, shouldOfferInstall } from '../model/skillsView';
import { useOverlayWhile } from './useOverlayWhile';
import { type ProjectSkillsState } from './useProjectSkills';

export interface SkillsPopupsOptions {
  readonly claudeOpen: boolean;
  readonly onReopenClaude: () => void;
  readonly onOverlayToggle: (isOpen: boolean) => void;
}

/**
 * O que aparece por cima da barra: o painel (chip), a pergunta de instalar (projeto sem nenhuma ou com skill nova, não
 * dispensada nesta sessão) e o "Reabrir o Claude" depois de instalar com o Claude aberto.
 */
export function useSkillsPopups(state: ProjectSkillsState, options: SkillsPopupsOptions) {
  const { claudeOpen, onReopenClaude, onOverlayToggle } = options;
  const [panelOpen, setPanelOpen] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const closePanel = useCallback(() => setPanelOpen(false), []);
  const offer = !panelOpen && shouldOfferInstall(state.skills);
  const reopen = state.changed && claudeOpen;
  useOverlayWhile(panelOpen || offer || reopen, onOverlayToggle);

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

  return {
    panelOpen,
    togglePanel: () => setPanelOpen(!panelOpen),
    closePanel,
    offer,
    reopen,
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
