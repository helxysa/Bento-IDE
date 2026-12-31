/**
 * Lê já e a cada `everyMs`, só com o painel aberto e a janela à vista, uma leitura por vez (uma
 * lenta não é atropelada pela seguinte). Devolve como parar.
 */
export function startPolling(open: boolean, read: () => Promise<void>, everyMs: number, visible: () => boolean): () => void {
  if (!open) {
    return () => undefined;
  }
  let busy = false;
  const tick = async () => {
    if (busy || !visible()) {
      return;
    }
    busy = true;
    await read().finally(() => (busy = false));
  };
  void tick();
  const timer = setInterval(() => void tick(), everyMs);
  return () => clearInterval(timer);
}
