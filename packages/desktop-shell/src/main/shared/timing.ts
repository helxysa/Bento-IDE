/** Recebe a duração de um passo (só nome e ms: nada de caminho ou conteúdo, R18). */
export type TimingSink = (event: string, ms: number) => void;

/** Começa a contar agora; a função devolvida, quando chamada, manda a duração para o `sink`. */
export function startTimer(sink: TimingSink | undefined, event: string): () => void {
  const started = Date.now();
  return () => sink?.(event, Date.now() - started);
}

/** Marcas para o log; `minMs` por passo descarta esperas que não dizem nada (ex.: backend já de pé). */
export function loggerTimingSink(
  logger: { readonly timing?: (event: string, ms: number) => void } | undefined,
  minMs: Readonly<Record<string, number>> = {}
): TimingSink {
  return (event: string, ms: number) => {
    if (ms >= (minMs[event] ?? 0)) {
      logger?.timing?.(event, ms);
    }
  };
}
