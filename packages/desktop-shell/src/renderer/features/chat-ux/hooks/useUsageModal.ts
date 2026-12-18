import { useCallback, useState } from 'react';
import { CLOSED_USAGE_MODAL, type UsageModalState } from './chatTypes';

/** Modal do `/usage`: consulta o uso da conta ativa na pasta da aba. */
export function useUsageModal(activeAccountId: string | null, workspaceDirectory: string | null) {
  const [usageModal, setUsageModal] = useState<UsageModalState>(CLOSED_USAGE_MODAL);

  const closeUsageModal = useCallback(() => setUsageModal(CLOSED_USAGE_MODAL), []);

  const requestUsage = useCallback(() => {
    setUsageModal({ open: true, loading: true, text: '', error: null });
    void window.bentoApi.claudeAccounts
      .getUsage(activeAccountId, workspaceDirectory ?? '.')
      .then((response) => {
        setUsageModal(
          response.ok
            ? { open: true, loading: false, text: response.data, error: null }
            : { open: true, loading: false, text: '', error: response.error.message }
        );
      })
      .catch((error: unknown) => {
        const msg = error instanceof Error ? error.message : 'Falha ao consultar /usage.';
        setUsageModal({ open: true, loading: false, text: '', error: msg });
      });
  }, [activeAccountId, workspaceDirectory]);

  return { usageModal, closeUsageModal, requestUsage };
}
