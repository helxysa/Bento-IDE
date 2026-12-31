import { useCallback, useState } from 'react';
import { type ServerDto, type ServersDto } from '@bento/core-domain';
import { needsConfirm } from '../model/panelItems';
import { terminalCommand } from '../model/panelRoom';

export interface PendingAction {
  readonly kind: 'stop' | 'restart';
  readonly item: ServerDto;
}

type Errors = Readonly<Record<string, string>>;

export interface ServerActionsOptions {
  readonly activeTabId: string | null;
  readonly refresh: () => Promise<void>;
  readonly onShowTab: (tabId: string) => Promise<void>;
}

/** Ligar, desligar, reiniciar e tirar da lista; o que mexe em outra aba pede confirmação. */
export function useServerActions(list: ServersDto | null, options: ServerActionsOptions) {
  const { activeTabId, refresh, onShowTab } = options;
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const report = useCallback((id: string, message: string) => setErrors((current) => ({ ...current, [id]: message })), []);

  /** Ligar leva até 20 s: relê logo (mostra "ligando") e de novo quando acaba. */
  const run = useCallback(
    async (id: string, task: () => Promise<string>) => {
      report(id, '');
      const done = task().catch(() => 'não deu certo');
      setTimeout(() => void refresh(), 300);
      report(id, await done);
      await refresh();
    },
    [refresh, report]
  );

  const api = () => window.bentoApi.taskTabs.servers;

  const perform = ({ kind, item }: PendingAction) => {
    const choice = { ticket: list?.ticket ?? '', pids: item.pid === null ? [] : [item.pid] };
    void run(item.id, async () => {
      if (kind === 'restart') {
        const response = await api().restart(item.id, choice);
        return response.ok ? '' : response.error.message;
      }
      const response = await api().stop(choice);
      if (!response.ok) {
        return response.error.message;
      }
      return response.data.expired ? 'a lista mudou, tente de novo' : response.data.failed.length > 0 ? 'não deu para desligar' : '';
    });
  };

  const request = (action: PendingAction) => (needsConfirm(action.item, activeTabId) ? setPending(action) : perform(action));

  return {
    pending,
    errors,
    /** Na aba dona, com o `cd` da pasta digitado e sem Enter. */
    openTerminal: (item: ServerDto) =>
      void onShowTab(item.tabs[0]?.id ?? '').then(() => window.bentoApi.taskTabs.runCommandInTerminal(terminalCommand(item))),
    toggle: (item: ServerDto) =>
      item.pid === null
        ? void run(item.id, async () => {
            const response = await api().start(item.id);
            return response.ok ? '' : response.error.message;
          })
        : request({ kind: 'stop', item }),
    restart: (item: ServerDto) => request({ kind: 'restart', item }),
    forget: (item: ServerDto) =>
      void run(item.id, async () => {
        const response = await api().forget(item.id);
        return response.ok ? '' : response.error.message;
      }),
    confirm: () => {
      if (pending) {
        perform(pending);
      }
      setPending(null);
    },
    cancel: () => setPending(null)
  };
}
