export interface ServerState {
  readonly state: 'ligando' | 'falhou';
  readonly reason: string | null;
}

/** O que está ligando ou falhou ao ligar; vale enquanto o Bento está aberto. */
export class ServerStates {
  private readonly states = new Map<string, ServerState>();

  public of(id: string): ServerState | undefined {
    return this.states.get(id);
  }

  /** Falso se já está ligando: uma operação por servidor de cada vez. */
  public begin(id: string): boolean {
    if (this.states.get(id)?.state === 'ligando') {
      return false;
    }
    this.states.set(id, { state: 'ligando', reason: null });
    return true;
  }

  public fail(id: string, reason: string): void {
    this.states.set(id, { state: 'falhou', reason });
  }

  public clear(id: string): void {
    this.states.delete(id);
  }
}
