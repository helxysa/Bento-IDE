import { type ReactNode, useCallback, useRef, useState } from 'react';
import { type ProjectDto, type WorkspaceColor, type WorkspaceDto } from '@bento/core-domain';
import {
  AgentBoardPage,
  AgentBoardRouteContext,
  type AgentTarget,
  useAgentBoardRoute,
  useAgentNavigation
} from './features/agents';
import { useRestartPlace } from './features/app-release';
import { DiagnosticsLogsModal } from './features/diagnostics';
import { IdeViewCover, preferTab, ProjectIdeShellPage } from './features/task-tabs';
import { WorkspacesOverviewPage } from './features/workspaces';

interface ActiveIdeSession {
  readonly workspace: WorkspaceDto;
  readonly project: ProjectDto;
}

interface FocusRequest {
  readonly tabId: string;
  readonly nonce: number;
  readonly showCli?: boolean;
}

/** Sem cor, o campo não existe no workspace. */
function withColor(workspace: WorkspaceDto, color: WorkspaceColor | null): WorkspaceDto {
  const copy: { -readonly [K in keyof WorkspaceDto]: WorkspaceDto[K] } = { ...workspace };
  delete copy.color;
  return color ? { ...copy, color } : copy;
}

export function App() {
  const [activeSession, setActiveSession] = useState<ActiveIdeSession | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [overviewDiagnosticsOpen, setOverviewDiagnosticsOpen] = useState(false);
  const agentNavigation = useAgentNavigation();
  // Quadro aberto pelo cartão do workspace: página inteira. Na IDE ele abre abaixo das abas.
  const boardRoute = useAgentBoardRoute();

  const [createRequested, setCreateRequested] = useState(false);
  const clicks = useRef(0);

  // Lateral e Quadro: abre o workspace/projeto e pede a aba exata (o Quadro também liga o CLI).
  const openAgent = useCallback(
    async (target: AgentTarget) => {
      const click = ++clicks.current;
      const resolved = await agentNavigation.resolve(target);
      // Outro clique veio depois: este não vale mais.
      if (!resolved || click !== clicks.current) {
        return;
      }
      if (resolved.tabId) {
        preferTab(resolved.project.id, resolved.tabId);
      }
      setActiveSession({ workspace: resolved.workspace, project: resolved.project });
      setFocusRequest(
        resolved.tabId
          ? { tabId: resolved.tabId, nonce: Date.now(), ...(resolved.showCli === undefined ? {} : { showCli: resolved.showCli }) }
          : null
      );
    },
    [agentNavigation]
  );
  const clearFocus = useCallback(() => setFocusRequest(null), []);
  const [boardRequest, setBoardRequest] = useState<string | null>(null);
  const openBoardIn = useCallback((workspaceId: string, projectId: string | null) => {
    setBoardRequest(workspaceId);
    void openAgent({ workspaceId, projectId, tabId: null, showCli: false });
  }, [openAgent]);
  const clearBoardRequest = useCallback(() => setBoardRequest(null), []);
  // A cor trocada na lateral vale já na barra da tela, sem reabrir o projeto.
  const recolor = useCallback((workspaceId: string, color: WorkspaceColor | null) => {
    setActiveSession((current) => (current?.workspace.id === workspaceId ? { ...current, workspace: withColor(current.workspace, color) } : current));
  }, []);
  // Depois do "Reiniciar agora" da versão nova, volta ao mesmo workspace, projeto e aba.
  useRestartPlace(useCallback((place) => void openAgent({ ...place, showCli: false }), [openAgent]));

  let page: ReactNode;
  if (boardRoute.board) {
    page = (
      <AgentBoardPage
        workspace={boardRoute.board}
        onBack={boardRoute.close}
        onSelect={(target) => {
          boardRoute.close();
          void openAgent(target);
        }}
      />
    );
  } else if (activeSession) {
    page = (
      <IdeViewCover>
        <ProjectIdeShellPage
          workspace={activeSession.workspace}
          project={activeSession.project}
          onSelectProject={(project) =>
            setActiveSession((current) => (current ? { ...current, project } : null))
          }
          onBackToOverview={(options) => {
            setCreateRequested(options?.create === true);
            setActiveSession(null);
          }}
          focusRequest={focusRequest}
          onFocusHandled={clearFocus}
          onOpenAgent={(target) => void openAgent(target)}
          onOpenBoardIn={openBoardIn}
          boardRequest={boardRequest}
          onBoardShown={clearBoardRequest}
          onColorChanged={recolor}
        />
      </IdeViewCover>
    );
  } else {
    page = (
      <>
        <WorkspacesOverviewPage
          onOpenProject={(workspace, project) => setActiveSession({ workspace, project })}
          onOpenDiagnostics={() => setOverviewDiagnosticsOpen(true)}
          initialCreateOpen={createRequested}
          onCreateShown={() => setCreateRequested(false)}
        />
        <DiagnosticsLogsModal
          open={overviewDiagnosticsOpen}
          onClose={() => setOverviewDiagnosticsOpen(false)}
        />
      </>
    );
  }

  return <AgentBoardRouteContext.Provider value={boardRoute.open}>{page}</AgentBoardRouteContext.Provider>;
}
