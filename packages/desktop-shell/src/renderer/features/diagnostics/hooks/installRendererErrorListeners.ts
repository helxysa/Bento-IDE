export function installRendererErrorListeners(): void {
  window.addEventListener('error', (event) => {
    const errObj = event.error instanceof Error ? event.error : null;
    void window.bentoApi?.diagnostics
      ?.reportRendererError({
        scope: 'renderer',
        event: 'window.error',
        message: event.message || errObj?.message || 'Erro não tratado na interface.',
        ...(errObj?.stack ? { stack: errObj.stack } : {}),
        details: { filename: event.filename, lineno: event.lineno, colno: event.colno }
      })
      .catch(() => undefined);
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? reason.stack : undefined;
    void window.bentoApi?.diagnostics
      ?.reportRendererError({
        scope: 'renderer',
        event: 'window.unhandledrejection',
        message,
        ...(stack ? { stack } : {})
      })
      .catch(() => undefined);
  });
}
