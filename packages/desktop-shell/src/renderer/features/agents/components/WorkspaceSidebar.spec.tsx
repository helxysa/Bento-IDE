import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceSidebar } from './WorkspaceSidebar';

describe('lateral encolhida', () => {
  it('em janela estreita sobra só o botão de abrir', () => {
    vi.stubGlobal('window', { innerWidth: 920 });
    const html = renderToStaticMarkup(<WorkspaceSidebar current={{ workspaceId: 'w1', projectId: 'p1', tabId: null }} tabsKey="" onSelect={() => undefined} onNewWorkspace={() => undefined} onShowAll={() => undefined} actions={{ rename: async () => undefined, setTag: async () => undefined }} />);
    vi.unstubAllGlobals();
    expect(html).toContain('aria-label="Abrir a lateral"');
    expect(html).not.toContain('sidebar-show-all');
  });
});
