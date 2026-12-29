/** Numera pedidos por chave: o que demorou e ficou para trás sabe que não vale mais. */
export class LatestByKey {
  private readonly turns = new Map<string, number>();

  /** Abre um pedido; a função devolvida diz se ele ainda é o mais novo da chave. */
  public begin(key: string): () => boolean {
    const turn = (this.turns.get(key) ?? 0) + 1;
    this.turns.set(key, turn);
    return () => this.turns.get(key) === turn;
  }
}
