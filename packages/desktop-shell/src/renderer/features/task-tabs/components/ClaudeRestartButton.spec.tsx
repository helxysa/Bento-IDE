import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type ClaudePanelState } from '../hooks/useClaudePanelLayout';
import { ClaudeRestartButton } from './ClaudeRestartButton';

function cli(patch: Partial<ClaudePanelState>): ClaudePanelState {
  return { browserOutdated: false, toolsOutdated: null, restartTerminal: () => undefined, reopenTerminalKeepingConversation: () => undefined, ...patch } as unknown as ClaudePanelState;
}

describe('Claude aberto antes da atualização do Bento (R75)', () => {
  it('o ↺ fica laranja e explica que reabre na mesma conversa', () => {
    const html = renderToStaticMarkup(<ClaudeRestartButton claudeCli={cli({ toolsOutdated: '0.1.44' })} />);
    expect(html).toContain('data-testid="restart-claude-cli-button"');
    expect(html).toContain('amber');
    expect(html).toContain('no Bento v0.1.44');
    expect(html).toContain('mesma conversa');
    expect(renderToStaticMarkup(<ClaudeRestartButton claudeCli={cli({ toolsOutdated: 'anterior' })} />)).toContain('numa versão anterior do Bento');
    expect(renderToStaticMarkup(<ClaudeRestartButton claudeCli={cli({ browserOutdated: true })} />)).toContain('navegador dele parou');
  });

  it('sem aviso, o ↺ é o normal (nova conversa), sem laranja', () => {
    const html = renderToStaticMarkup(<ClaudeRestartButton claudeCli={cli({})} />);
    expect(html).toContain('abre uma nova');
    expect(html).not.toContain('amber');
  });
});
