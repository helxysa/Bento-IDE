/** Enquanto uma volta não termina, quem chama de novo espera por ela em vez de abrir outra. */
export function oneAtATime(work: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  return () =>
    (running ??= work().finally(() => {
      running = null;
    }));
}
