import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type AgentWorkspaceDto, type WorkspaceDto } from '@bento/core-domain';
import { resolveAgentTarget } from '../hooks/useAgentNavigation';
import { AgentFlowLane } from './AgentFlowLane';

const lane: AgentWorkspaceDto = {
  workspaceId: 'w1',
  workspaceName: 'anti', color: null, reminders: [],
  projects: [{ projectId: 'p1', projectName: 'flake', agents: [] }]
};

const workspaces = [
  { id: 'w1', projects: [{ id: 'p1' }, { id: 'p2' }] },
  { id: 'w2', projects: [] }
] as unknown as WorkspaceDto[];

describe('Central de Agentes: entrar sem aba ativa', () => {
  it('workspace e projeto são botões mesmo sem nenhum agente ativo', () => {
    const html = renderToStaticMarkup(<AgentFlowLane workspace={lane} now={0} visible={() => false} onSelect={() => undefined} />);
    expect(html).toContain('data-testid="enter-workspace-w1"');
    expect(html).toContain('data-testid="enter-project-p1"');
    expect(html).not.toContain('workspace-color-edge');
    expect(renderToStaticMarkup(<AgentFlowLane workspace={{ ...lane, color: 'ambar' }} now={0} visible={() => false} onSelect={() => undefined} />)).toContain('bg-amber-400/70');
  });

  it('sem projeto entra no primeiro; sem aba só abre o projeto; workspace vazio não leva a lugar nenhum', () => {
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: null, tabId: null })).toMatchObject({ project: { id: 'p1' }, tabId: null });
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: 'p2', tabId: null })).toMatchObject({ project: { id: 'p2' } });
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w2', projectId: null, tabId: null })).toBeNull();
  });
});
