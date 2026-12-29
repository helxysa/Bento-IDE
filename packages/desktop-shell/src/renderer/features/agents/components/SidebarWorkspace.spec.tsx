import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type AgentNodeDto, type AgentWorkspaceDto } from '@bento/core-domain';
import { SidebarWorkspace } from './SidebarWorkspace';
import { tabRowHint } from './sidebarHint';

const agent = { tabId: 't1', tabIndex: 1, tabTitle: 'api', branchName: null, isRootTab: true, title: 'api', conversation: 'corrigir login', status: 'active', lastActivityAt: null } as AgentNodeDto;
const workspace: AgentWorkspaceDto = {
  workspaceId: 'w1', workspaceName: 'Um', color: null, reminders: [],
  projects: [{ projectId: 'p1', projectName: 'alfa', agents: [agent] }, { projectId: 'p2', projectName: 'gama', agents: [] }]
};

const render = (expanded: boolean, value = workspace) =>
  renderToStaticMarkup(<SidebarWorkspace workspace={value} expanded={expanded} current={{ workspaceId: 'w1', projectId: 'p1', tabId: 't1' }} memory={new Map()} onToggle={() => undefined} onSelect={() => undefined} />);

describe('linha de workspace da lateral', () => {
  it('expandido mostra projetos (mesmo sem aba, R50) e a aba atual marcada', () => {
    const html = render(true);
    expect(html).toContain('data-testid="sidebar-project-p2"');
    expect(html).toMatch(/data-testid="sidebar-tab-t1"[^>]*aria-current="page"/);
  });

  it('recolhido esconde os projetos; workspace sem projeto não entra', () => {
    expect(render(false)).not.toContain('sidebar-project-');
    expect(render(true, { ...workspace, projects: [] })).toMatch(/disabled=""[^>]*data-testid="sidebar-workspace-w1"/);
  });

  it('a dica traz conversa, branch e memória', () => {
    const MB = 1024 ** 2;
    const memory = { tabId: 't1', claude: 700 * MB, browser: 0, terminal: 0, commandTerminals: 0, commandTerminalCount: 0, total: 700 * MB, view: 300 * MB, all: 1000 * MB };
    expect(tabRowHint(agent, memory)).toBe('api — conversa: corrigir login\naba 1 · raiz\n1000 MB · Memória: Claude e MCPs 700 MB · Editor 300 MB');
  });
});
