const WINDOW_MS = 5 * 60 * 1000;
const MAX_RELOADS = 2;

interface Gone {
  readonly reason: string;
  readonly exitCode: number;
}

interface CrashableContents {
  on(event: 'render-process-gone', listener: (event: unknown, details: Gone) => void): unknown;
  isDestroyed(): boolean;
}

interface CrashDeps {
  readonly log: (details: Gone) => void;
  readonly reload: () => void;
  readonly warn: () => void;
  readonly now: () => number;
}

/** Tela que cai é registrada e recarregada, no máximo 2 vezes em 5 minutos; depois disso, só avisa (R55). */
export function watchViewCrash(contents: CrashableContents, deps: CrashDeps): void {
  let reloads: number[] = [];
  contents.on('render-process-gone', (_event, { reason, exitCode }) => {
    if (reason === 'clean-exit') {
      return;
    }
    deps.log({ reason, exitCode });
    if (contents.isDestroyed()) {
      return;
    }
    const now = deps.now();
    reloads = reloads.filter((at) => now - at < WINDOW_MS);
    if (reloads.length >= MAX_RELOADS) {
      deps.warn();
      return;
    }
    reloads.push(now);
    deps.reload();
  });
}

/** Processo filho (GPU, rede, utilitário): o Chromium sobe outro sozinho, aqui só fica registrado. */
export function childGone(
  details: Gone & { readonly type: string; readonly name?: string | undefined },
  log: (entry: Gone & { readonly type: string; readonly name?: string }) => void
): void {
  const { type, reason, exitCode, name } = details;
  if (reason !== 'clean-exit') {
    log({ type, reason, exitCode, ...(name ? { name } : {}) });
  }
}
