/** Um passo do navegador com o código que o repete. */
export interface RecordedStep {
  readonly tool: string;
  readonly code: string;
}

const MAX_STEPS = 200;

/**
 * Passos do bento-browser de cada aba desde o último `save_flow`, só em memória. O código pode ter
 * o que foi digitado; só vai a disco quando o Claude salva o fluxo, na pasta da aba (git ignora).
 */
export class FlowRecorder {
  private readonly steps = new Map<string, RecordedStep[]>();

  public append(tabId: string, step: RecordedStep): void {
    const list = this.steps.get(tabId) ?? [];
    list.push(step);
    this.steps.set(tabId, list.slice(-MAX_STEPS));
  }

  public recorded(tabId: string): ReadonlyArray<RecordedStep> {
    return this.steps.get(tabId) ?? [];
  }

  public clear(tabId: string): void {
    this.steps.delete(tabId);
  }
}
