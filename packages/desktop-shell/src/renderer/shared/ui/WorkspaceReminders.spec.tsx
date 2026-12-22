import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WorkspaceReminders } from './WorkspaceReminders';

describe('lembretes do workspace', () => {
  it('só ícone; a bolinha aparece quando há algo pendente e o título lista os lembretes', () => {
    const pending = renderToStaticMarkup(<WorkspaceReminders workspaceId="w" workspaceName="boss" reminders={['revisar PR', 'deploy']} />);
    expect(pending).toContain('data-testid="reminders-dot-boss"');
    expect(pending).toContain('title="Pendente: revisar PR, deploy"');
    const empty = renderToStaticMarkup(<WorkspaceReminders workspaceId="w" workspaceName="boss" reminders={undefined} />);
    expect(empty).not.toContain('reminders-dot-boss');
    expect(empty).toContain('title="Lembretes"');
  });
});
