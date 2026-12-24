import { FOCUS_RING, HIT_AREA_SMALL } from '../../../shared/ui';
import { type AppUpdateState, useAppUpdate } from '../hooks/useAppUpdate';
import { restartTooltip } from '../model/appUpdateView';

const ACTION = `${HIT_AREA_SMALL} ${FOCUS_RING} inline-flex h-5 cursor-pointer items-center rounded px-1.5 hover:bg-white/[0.09] disabled:cursor-default disabled:opacity-60`;

/** Chip discreto da barra da janela: só aparece com versão nova baixada e some no "Depois". */
export function AppUpdateChip({ state }: { readonly state: AppUpdateState }) {
  const { status, pending, restarting, error } = state;
  if (!status || !pending) {
    return null;
  }
  return (
    <div
      data-testid="app-update-chip"
      title={error ?? restartTooltip(status, pending)}
      className="bento-no-drag flex h-6 shrink-0 items-center gap-2 rounded-md border border-white/[0.08] bg-white/[0.04] pl-2 pr-1 text-[11px]"
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-300" aria-hidden="true" />
      <span className="text-zinc-300">Bento atualizado para v{pending}</span>
      {error ? <span className="text-rose-300">não reiniciou</span> : null}
      <button type="button" data-testid="app-update-restart" disabled={restarting} onClick={state.restartNow} className={`${ACTION} text-violet-300`}>
        {restarting ? 'Reiniciando…' : 'Reiniciar agora'}
      </button>
      <button type="button" data-testid="app-update-later" disabled={restarting} onClick={state.later} className={`${ACTION} text-zinc-500 hover:text-zinc-100`}>
        Depois
      </button>
    </div>
  );
}

/** O chip ligado à versão do Bento; `tabId` é onde o app reabre depois de reiniciar. */
export function AppUpdateNotice({ tabId }: { readonly tabId: string | null }) {
  return <AppUpdateChip state={useAppUpdate(tabId)} />;
}
