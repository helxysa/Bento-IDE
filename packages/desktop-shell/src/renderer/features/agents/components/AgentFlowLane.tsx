import { type AgentNodeDto, type AgentWorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../types';
import { WorkspaceColorEdge, WorkspaceReminders } from '../../../shared/ui';
import { AgentNode } from './AgentNode';

export interface AgentFlowLaneProps {
  readonly workspace: AgentWorkspaceDto;
  readonly now: number;
  /** Mostra só os agentes que passam neste filtro. */
  readonly visible: (agent: AgentNodeDto) => boolean;
  readonly onSelect: (target: AgentTarget) => void;
}

/** Bloco de um workspace: cada projeto vira uma fileira de blocos ligados, na ordem das abas. */
export function AgentFlowLane({ workspace, now, visible, onSelect }: AgentFlowLaneProps) {
  return (
    <section data-testid={`agent-lane-${workspace.workspaceId}`} className="relative rounded-md border border-white/[0.08]">
      <WorkspaceColorEdge color={workspace.color} side="left" />
      <h3 className="flex items-center rounded-t-md border-b border-white/[0.08] bg-[#1b1d23] pr-1 text-[12px] font-medium text-zinc-100">
        <button
          type="button"
          title={`Entrar no workspace ${workspace.workspaceName}`}
          data-testid={`enter-workspace-${workspace.workspaceId}`}
          disabled={workspace.projects.length === 0}
          onClick={() => onSelect({ workspaceId: workspace.workspaceId, projectId: null, tabId: null })}
          className="group/enter flex min-w-0 flex-1 cursor-pointer items-center gap-1 px-3 py-1 text-left hover:bg-white/[0.05] disabled:cursor-default"
        >
          <span className="text-violet-300">▸</span> {workspace.workspaceName}
          <span className="ml-auto text-[11px] font-normal text-zinc-500 opacity-0 group-hover/enter:opacity-100">Entrar →</span>
        </button>
        <WorkspaceReminders workspaceId={workspace.workspaceId} workspaceName={workspace.workspaceName} reminders={workspace.reminders} />
      </h3>
      <div className="flex flex-col gap-3 p-3">
        {workspace.projects.map((project) => {
          const agents = project.agents.filter(visible);
          return (
            <div key={project.projectId}>
              <button
                type="button"
                title={`Entrar em ${project.projectName}`}
                data-testid={`enter-project-${project.projectId}`}
                onClick={() => onSelect({ workspaceId: workspace.workspaceId, projectId: project.projectId, tabId: null })}
                className="mb-1.5 cursor-pointer text-zinc-500 hover:text-zinc-100 hover:underline"
              >
                {project.projectName}
              </button>
              {agents.length === 0 ? (
                <p className="text-zinc-600">—</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {agents.map((agent) => (
                      <AgentNode
                        key={agent.tabId}
                        agent={agent}
                        now={now}
                        onSelect={() =>
                          onSelect({
                            workspaceId: workspace.workspaceId,
                            projectId: project.projectId,
                            tabId: agent.tabId
                          })
                        }
                      />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
