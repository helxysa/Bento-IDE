import { useCallback, useEffect, useState } from 'react';
import { type AppUpdateStatusDto } from '@bento/core-domain';
import { dismissUpdate, versionToAnnounce } from '../model/appUpdateView';

export interface AppUpdateState {
  readonly status: AppUpdateStatusDto | null;
  /** Versão nova a anunciar (null = esconde o chip). */
  readonly pending: string | null;
  readonly restarting: boolean;
  readonly error: string | null;
  readonly restartNow: () => void;
  readonly later: () => void;
}

/** Versão do Bento (lida ao montar e avisada pelo main quando a nova termina de baixar). */
export function useAppVersionStatus(): AppUpdateStatusDto | null {
  const [status, setStatus] = useState<AppUpdateStatusDto | null>(null);
  useEffect(() => {
    let cancelled = false;
    void window.bentoApi.appUpdate
      .status()
      .then((response) => !cancelled && response.ok && setStatus(response.data))
      .catch(() => undefined);
    const stop = window.bentoApi.appUpdate.onReady((next) => setStatus(next));
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return status;
}

/** " · Bento vX.Y.Z" para cabeçalhos (vazio até ler a versão). */
export function useAppVersionLabel(): string {
  const running = useAppVersionStatus()?.running;
  return running ? ` · Bento v${running}` : '';
}

/** Chip "Bento atualizado · Reiniciar" (R75): `tabId` é onde o app reabre (null = tela de Workspaces). */
export function useAppUpdate(tabId: string | null): AppUpdateState {
  const status = useAppVersionStatus();
  const [, setDismissed] = useState(0);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = versionToAnnounce(status);

  const restartNow = useCallback(() => {
    setRestarting(true);
    setError(null);
    void window.bentoApi.appUpdate
      .restart(tabId)
      .then((response) => (response.ok ? undefined : response.error.message))
      .catch((failure: unknown) => (failure instanceof Error ? failure.message : 'Falha ao reiniciar o Bento.'))
      .then((message) => {
        // Deu certo: o app já está fechando. Só a falha volta para a tela.
        if (message) {
          setError(message);
          setRestarting(false);
        }
      });
  }, [tabId]);

  const later = useCallback(() => {
    if (pending) {
      dismissUpdate(pending);
      setDismissed((count) => count + 1);
    }
  }, [pending]);

  return { status, pending, restarting, error, restartNow, later };
}
