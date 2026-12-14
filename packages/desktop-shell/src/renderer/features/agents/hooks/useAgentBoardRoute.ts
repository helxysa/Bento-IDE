import { createContext, useCallback, useContext, useState } from 'react';
import { type WorkspaceDto } from '@bento/core-domain';

export type AgentBoardWorkspace = Pick<WorkspaceDto, 'id' | 'name'>;
type OpenAgentBoard = (workspace: AgentBoardWorkspace) => void;

/** Abre a página do quadro do cartão do workspace sem passar props pela árvore. */
export const AgentBoardRouteContext = createContext<OpenAgentBoard>(() => undefined);

export function useOpenAgentBoard(): OpenAgentBoard {
  return useContext(AgentBoardRouteContext);
}

/** Rota da página inteira do quadro no App (só a visão de workspaces; na IDE ele abre abaixo das abas). */
export function useAgentBoardRoute() {
  const [board, setBoard] = useState<AgentBoardWorkspace | null>(null);
  const open = useCallback((workspace: AgentBoardWorkspace) => setBoard({ id: workspace.id, name: workspace.name }), []);
  const close = useCallback(() => setBoard(null), []);
  return { board, open, close };
}
