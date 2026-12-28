/** Passada a cada minuto pelas abas abertas; uma de cada vez. */
const SWEEP_INTERVAL_MS = 60 * 1000;

export class ClaudeToolsSweeper {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  public constructor(private readonly sweepOnce: () => Promise<unknown>) {}

  public start(intervalMs = SWEEP_INTERVAL_MS): void {
    this.stop();
    this.timer = setInterval(() => void this.run(), intervalMs);
    this.timer.unref();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async run(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    await this.sweepOnce().catch(() => undefined);
    this.running = false;
  }
}
