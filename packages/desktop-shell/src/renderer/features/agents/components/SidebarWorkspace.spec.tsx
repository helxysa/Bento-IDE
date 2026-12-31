import { isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type AgentNodeDto, type AgentWorkspaceDto } from '@bento/core-domain';
import { SidebarWorkspace } from './SidebarWorkspace';
import { tabRowHint } from './sidebarHint';

const agent = { tabId: 't1', tabIndex: 1, tabTitle: 'api', branchName: null, isRootTab: true, title: 'api', conversation: 'corrigir login', status: 'active', lastActivityAt: null } as AgentNodeDto;
const alfa = { projectId: 'p1', projectName: 'alfa', agents: [agent] };
const workspace: AgentWorkspaceDto = {
  workspaceId: 'w1', workspaceName: 'Um', color: null, reminders: [],
  projects: [alfa, { projectId: 'p2', projectName: 'gama', agents: [] }]
};
const count = (html: string, part: string) => html.split(part).length - 1;

const noop = () => undefined;
const extra = { actions: { rename: async () => undefined, setTag: async () => undefined }, adding: false, onAdd: noop, onCreate: noop };

const render = (expanded: boolean, value = workspace, here = 'w1') =>
  renderToStaticMarkup(<SidebarWorkspace {...extra} workspace={value} expanded={expanded} current={{ workspaceId: here, projectId: 'p1', tabId: 't1' }} memory={new Map()} onToggle={() => undefined} onSelect={() => undefined} />);

type Props = { readonly 'data-testid'?: string; readonly onClick?: () => void; readonly children?: ReactNode };

/** Props do elemento com o test id, sem DOM: o componente não usa hooks. */
function find(node: ReactNode, testId: string): Props | null {
  if (Array.isArray(node)) {
    return node.map((child: ReactNode) => find(child, testId)).find(Boolean) ?? null;
  }
  if (!isValidElement<Props>(node)) {
    return null;
  }
  return node.props['data-testid'] === testId ? node.props : find(node.props.children, testId);
}

describe('linha de workspace da lateral', () => {
  it('uma pasta: as abas vêm direto, sem a linha com o nome da pasta', () => {
    const html = render(true, { ...workspace, projects: [alfa] });
    expect(html).not.toContain('sidebar-project-');
    expect(html).not.toContain('>alfa<');
    expect(html).toMatch(/data-testid="sidebar-tab-t1"[^>]*aria-current="page"/);
  });

  it('duas pastas: grupo com nome para leitor de tela e linha fina; nome à vista só na pasta sem aba', () => {
    const html = render(true);
    expect(html).toContain('aria-label="Pasta alfa"');
    expect(html).toContain('border-t border-white/[0.08]');
    expect(html).not.toContain('sidebar-project-p1');
    expect(html).toContain('data-testid="sidebar-project-p2"');
  });

  it('recolhido esconde as pastas; workspace sem projeto não entra', () => {
    expect(render(false)).not.toContain('sidebar-project-');
    expect(render(true, { ...workspace, projects: [] })).toMatch(/disabled=""[^>]*data-testid="sidebar-workspace-w1"/);
  });

  it('a cor do workspace fica junto do nome e marca a aba atual, mesmo com o mouse em cima', () => {
    const html = render(true, { ...workspace, color: 'laranja' });
    expect(count(html, 'bg-orange-400/70')).toBe(2);
    const row = html.match(/<button[^>]*sidebar-tab-t1[^>]*>/)?.[0] ?? '';
    expect(row).toContain('bg-orange-400/[0.12]');
    expect(row).not.toContain('hover:bg-');
    expect(html).not.toContain('workspace-color-edge');
  });

  it('sem cor (ou cor desconhecida): nome sem marca, aba atual em violeta', () => {
    for (const color of [null, 'xadrez']) {
      const html = render(true, { ...workspace, color });
      expect(count(html, 'bg-violet-400/70')).toBe(1);
      expect(html).toContain('bg-violet-400/[0.12]');
    }
  });

  it('aba atual fora da vista (recolhido ou sem aba): o fundo vai na linha do workspace', () => {
    expect(render(false)).toContain('data-testid="sidebar-current-row"');
    expect(render(true)).not.toContain('sidebar-current-row');
    expect(render(true, { ...workspace, projects: [{ ...alfa, agents: [] }] })).toContain('data-testid="sidebar-current-row"');
    expect(render(false, workspace, 'outro')).not.toContain('sidebar-current-row');
  });

  it('seta e nome numa peça só: o nome entra no outro workspace; no atual, abre e fecha a lista', () => {
    const calls: string[] = [];
    const clickName = (currentWorkspaceId: string) => {
      const element = SidebarWorkspace({ ...extra, workspace, expanded: false, current: { workspaceId: currentWorkspaceId, projectId: 'p1', tabId: 't1' }, memory: new Map(), onToggle: () => calls.push('lista'), onSelect: (target) => calls.push(`entra ${target.workspaceId}`) });
      find(element, 'sidebar-workspace-w1')?.onClick?.();
    };
    clickName('outro');
    clickName('w1');
    expect(calls).toEqual(['entra w1', 'lista']);
  });

  it('a linha mostra [tag] antes do nome, sem bolinha de sessão', () => {
    const html = render(true, { ...workspace, projects: [{ ...alfa, agents: [{ ...agent, tag: 'feat' }] }] });
    const row = html.match(/<button[^>]*sidebar-tab-t1[\s\S]*?<\/button>/)?.[0] ?? '';
    expect(row.replaceAll('<!-- -->', '')).toContain('>[feat]</span><span class="truncate">api<');
    expect(row).not.toContain('emerald');
  });

  it('o "+" do workspace abre o campo na pasta atual; sem projeto, fica desligado', () => {
    expect(render(true)).toContain('data-testid="sidebar-new-tab-w1"');
    const open = renderToStaticMarkup(<SidebarWorkspace {...extra} adding workspace={workspace} expanded current={{ workspaceId: 'w1', projectId: 'p2', tabId: null }} memory={new Map()} onToggle={noop} onSelect={noop} />);
    expect(open).toContain('placeholder="Nome da aba em gama"');
    expect(render(true, { ...workspace, projects: [] })).toMatch(/disabled=""[^>]*data-testid="sidebar-new-tab-w1"/);
  });

  it('a dica traz conversa, branch e memória', () => {
    const MB = 1024 ** 2;
    const memory = { tabId: 't1', claude: 700 * MB, browser: 0, terminal: 0, commandTerminals: 0, commandTerminalCount: 0, detached: 0, total: 700 * MB, view: 300 * MB, all: 1000 * MB };
    expect(tabRowHint(agent, memory, 'alfa')).toContain('aba 1 · raiz · pasta alfa · Claude rodando');
    expect(tabRowHint(agent, memory)).toBe('api — conversa: corrigir login\naba 1 · raiz · Claude rodando\n1000 MB · Memória: Claude e MCPs 700 MB · Editor 300 MB');
  });
});
