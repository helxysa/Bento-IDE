/** Uma tarefa de cada vez por chave; a falha de uma não trava a próxima. */
export class SerialByKey {
  private readonly tails = new Map<string, Promise<unknown>>();

  public run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (this.tails.get(key) ?? Promise.resolve()).then(task, task);
    this.tails.set(key, result.catch(() => undefined));
    return result;
  }
}
