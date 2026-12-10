import { createContext, useCallback, useContext, useState } from 'react';
import { type WorkspaceDto } from '@bento/core-domain';

export type AgentBoardWorkspace = Pick<WorkspaceDto, 'id' | 'name'>;
type OpenAgentBoard = (workspace?: AgentBoardWorkspace) => void;

/** Abre a página do quadro de qualquer ponto (cartão do workspace, barra da IDE) sem passar props pela árvore. */
export const AgentBoardRouteContext = createContext<OpenAgentBoard>(() => undefined);

export function useOpenAgentBoard(): OpenAgentBoard {
  return useContext(AgentBoardRouteContext);
}

/** Rota da página do quadro no App. Sem workspace explícito, usa o que está aberto na IDE. */
export function useAgentBoardRoute(current: AgentBoardWorkspace | null) {
  const [board, setBoard] = useState<AgentBoardWorkspace | null>(null);

  const open = useCallback(
    (workspace?: AgentBoardWorkspace) => {
      const target = workspace ?? current;
      if (!target) {
        return;
      }
      // As views do Theia ficam por cima do renderer: some com elas antes de mostrar a página.
      void Promise.all([window.bentoApi.taskTabs.setRightInset(0), window.bentoApi.taskTabs.hideViews()]).finally(() =>
        setBoard({ id: target.id, name: target.name })
      );
    },
    [current]
  );
  const close = useCallback(() => setBoard(null), []);

  return { board, open, close };
}
