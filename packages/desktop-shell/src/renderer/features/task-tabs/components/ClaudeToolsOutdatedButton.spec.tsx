import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClaudeToolsOutdatedButton } from './ClaudeBrowserOutdatedButton';

describe('Claude aberto antes da atualização do Bento (R75)', () => {
  it('oferece reabrir na mesma conversa, dizendo com que Bento ele abriu', () => {
    const html = renderToStaticMarkup(<ClaudeToolsOutdatedButton version="0.1.44" onReopen={() => undefined} />);
    expect(html).toContain('data-testid="claude-tools-outdated-button"');
    expect(html).toContain('Ferramentas novas · reabrir Claude');
    expect(html).toContain('no Bento v0.1.44');
    expect(html).toContain('mesma conversa');
    expect(renderToStaticMarkup(<ClaudeToolsOutdatedButton version="anterior" onReopen={() => undefined} />)).toContain('numa versão anterior do Bento');
  });
});
