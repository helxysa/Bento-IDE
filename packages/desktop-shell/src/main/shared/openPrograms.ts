/** Programa aberto agora, com o que se sabe dele sem ler a memória nem o ambiente. */
export interface OpenProgram {
  readonly pid: number;
  /** Quem abriu; 0 quando já saiu. */
  readonly ppid: number;
  readonly startTime: number;
  readonly rssBytes: number;
  readonly executable: string;
  /** Só para reconhecer o programa: não vai para a tela nem para o log (R18). */
  readonly args: ReadonlyArray<string>;
  /** Portas em que escuta. */
  readonly ports: ReadonlyArray<number>;
  /** Portas desta máquina em que está conectado. */
  readonly connectedTo: ReadonlyArray<number>;
}

export interface OpenPrograms {
  /** Falha é erro, nunca "nada aberto". */
  list(): Promise<ReadonlyArray<OpenProgram>>;
}
