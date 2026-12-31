import { describe, expect, it } from 'vitest';
import { type TaskTab } from '@bento/core-domain';
import { openTabSessions } from './openTabSessions';

const CLAUDE = { sessionName: 'bento_proj_1_ab12_claude', workingDirectory: '/p', tabIndex: 1, portOffset: 0 };

function sessionsWith(findAll: () => Promise<ReadonlyArray<string>>) {
  const alive = new Set<string>();
  const sessions = openTabSessions(
    {
      ensureSession: async ({ sessionName }) => void alive.add(sessionName),
      killSession: async (name) => void alive.delete(name)
    },
    { findAll: async () => (await findAll()).map((tmuxSessionName) => ({ tmuxSessionName }) as TaskTab) }
  );
  return { sessions, alive };
}

describe('openTabSessions', () => {
  it('sessão que nasce com a aba já fechada é encerrada, sem erro para quem pediu', async () => {
    const { sessions, alive } = sessionsWith(async () => ['bento_proj_1_ab1', 'bento_proj_2_cd34']);
    await sessions.ensureSession(CLAUDE);
    expect([...alive]).toEqual([]);
  });

  it('com a aba aberta, o Claude e o terminal de comando dela ficam', async () => {
    const { sessions, alive } = sessionsWith(async () => ['bento_proj_1_ab12']);
    await sessions.ensureSession(CLAUDE);
    await sessions.ensureSession({ ...CLAUDE, sessionName: 'bento_proj_1_ab12_cmd3' });
    expect([...alive]).toEqual([CLAUDE.sessionName, 'bento_proj_1_ab12_cmd3']);
  });

  it('sem conseguir ler as abas, não encerra nada', async () => {
    const { sessions, alive } = sessionsWith(async () => Promise.reject(new Error('Falha ao ler tabs.json')));
    await expect(sessions.ensureSession(CLAUDE)).rejects.toThrow('tabs.json');
    expect([...alive]).toEqual([CLAUDE.sessionName]);
  });
});
