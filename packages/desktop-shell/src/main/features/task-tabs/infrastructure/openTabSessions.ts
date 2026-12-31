import { baseSessionName, type TaskTabRepository, type TerminalSessionGateway } from '@bento/core-domain';

type Sessions = Pick<TerminalSessionGateway, 'ensureSession' | 'killSession'>;

/**
 * Sessões que só ficam de pé com a aba aberta. Fechar tira a aba da lista e só depois encerra as
 * sessões dela: a que nasce nesse meio-tempo escaparia da limpeza e ficaria viva sem aba. Não vira
 * erro: a tela fecharia junto o Claude da aba seguinte.
 */
export function openTabSessions(sessions: Sessions, tabs: Pick<TaskTabRepository, 'findAll'>): Sessions {
  return {
    ensureSession: async (request) => {
      await sessions.ensureSession(request);
      const tabSessionName = baseSessionName(request.sessionName);
      if (!(await tabs.findAll()).some((tab) => tab.tmuxSessionName === tabSessionName)) {
        await sessions.killSession(request.sessionName);
      }
    },
    killSession: (sessionName) => sessions.killSession(sessionName)
  };
}
