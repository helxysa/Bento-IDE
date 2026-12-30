/** Depois disso a view volta à limitação normal, avisando ou não que ficou pronta. */
export const PRELOAD_DEADLINE_MS = 15_000;

export interface ThrottledContents {
  setBackgroundThrottling(allowed: boolean): void;
  isDestroyed(): boolean;
}

/**
 * View coberta por outra para de desenhar (0 quadros/s), e o Theia não monta. Enquanto carrega por
 * baixo da aba ativa, ela fica sem a limitação de segundo plano.
 */
export class BackgroundRelax {
  private readonly pending = new Map<string, { contents: ThrottledContents; timer: ReturnType<typeof setTimeout> }>();

  public start(tabId: string, contents: ThrottledContents): void {
    this.end(tabId);
    contents.setBackgroundThrottling(false);
    this.pending.set(tabId, { contents, timer: setTimeout(() => this.end(tabId), PRELOAD_DEADLINE_MS) });
  }

  public end(tabId: string): void {
    const entry = this.pending.get(tabId);
    if (!entry) {
      return;
    }
    clearTimeout(entry.timer);
    this.pending.delete(tabId);
    if (!entry.contents.isDestroyed()) {
      entry.contents.setBackgroundThrottling(true);
    }
  }
}
