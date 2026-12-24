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
    const html = renderToStaticMarkup(<AgentFlowLane workspace={lane} now={0} memory={new Map()} onSelect={() => undefined} />);
    expect(html).toContain('data-testid="enter-workspace-w1"');
    expect(html).toContain('data-testid="enter-project-p1"');
    expect(html).not.toContain('workspace-color-edge');
    expect(renderToStaticMarkup(<AgentFlowLane workspace={{ ...lane, color: 'ambar' }} now={0} memory={new Map()} onSelect={() => undefined} />)).toContain('bg-amber-400/70');
  });

  it('cada aba mostra a memória somada, com as partes na dica', () => {
    const agent = { tabId: 't1', tabIndex: 1, tabTitle: 'api', branchName: null, isRootTab: true, title: 'api', conversation: null, status: 'active', lastActivityAt: null } as const;
    const withTab = { ...lane, projects: [{ projectId: 'p1', projectName: 'flake', agents: [agent] }] };
    const MB = 1024 ** 2;
    const memory = new Map([['t1', { tabId: 't1', claude: 700 * MB, browser: 0, terminal: 20 * MB, commandTerminals: 0, commandTerminalCount: 0, total: 720 * MB, view: 300 * MB, all: 1020 * MB }]]);
    const html = renderToStaticMarkup(<AgentFlowLane workspace={withTab} now={0} memory={memory} onSelect={() => undefined} />);
    expect(html).toContain('data-testid="agent-memory-t1"');
    expect(html).toContain('1020 MB');
    expect(html).toContain('Editor 300 MB');
  });

  it('sem projeto entra no primeiro; sem aba só abre o projeto; workspace vazio não leva a lugar nenhum', () => {
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: null, tabId: null })).toMatchObject({ project: { id: 'p1' }, tabId: null });
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: 'p2', tabId: null })).toMatchObject({ project: { id: 'p2' } });
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w2', projectId: null, tabId: null })).toBeNull();
  });
});
