import { type TaskTabDto } from '@bento/core-domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PillTabItem } from './PillTabItem';

describe('PillTabItem', () => {
  it('mostra o nome dado pela pessoa e avisa como renomear', () => {
    const tab = { id: 't', index: 2, title: 'Login SSO', status: 'active', branchName: 'bento/aba-2', workspaceDirectory: '/w' } as unknown as TaskTabDto;
    const html = renderToStaticMarkup(
      <PillTabItem projectId="p" tab={tab} isActive onSelect={() => undefined} onClose={() => undefined} onRename={() => undefined} />
    );
    expect(html).toContain('>Login SSO<');
    expect(html).toContain('Duplo clique ou F2 para renomear');
    expect(html).not.toContain('rename-tab-2');
  });
});
