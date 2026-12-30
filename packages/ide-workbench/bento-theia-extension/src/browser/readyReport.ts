export interface ReadyBridge {
  reportReady?(stage: 'ide' | 'cli'): void;
}

/** Conta ao Bento que a IDE (ou o CLI) já está na tela: dois quadros depois, o desenho saiu. */
export function reportReady(
  stage: 'ide' | 'cli',
  bridge: ReadyBridge | undefined,
  frame: (next: () => void) => void = (next) => void requestAnimationFrame(next)
): void {
  frame(() => frame(() => bridge?.reportReady?.(stage)));
}
