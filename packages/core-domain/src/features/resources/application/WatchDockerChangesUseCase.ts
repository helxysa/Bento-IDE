import { type DockerEventsGateway, type DockerWatch } from '../domain/ResourcePorts';

/**
 * Avisa quem está com a tela Recursos aberta quando um container ou volume muda. Um único
 * `docker events` enquanto houver alguém observando; para quando o último sai. Rajadas
 * (compose subindo vários containers) viram um aviso só.
 */
export class WatchDockerChangesUseCase {
  private readonly listeners = new Map<string, () => void>();
  private watch: DockerWatch | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  public constructor(
    private readonly events: DockerEventsGateway,
    private readonly debounceMs: number = 400
  ) {}

  public subscribe(watcherId: string, onChange: () => void): void {
    this.listeners.set(watcherId, onChange);
    this.watch ??= this.events.watch(() => this.schedule());
  }

  public unsubscribe(watcherId: string): void {
    this.listeners.delete(watcherId);
    if (this.listeners.size > 0) {
      return;
    }
    this.watch?.stop();
    this.watch = null;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private schedule(): void {
    if (this.timer) {
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      for (const listener of this.listeners.values()) {
        listener();
      }
    }, this.debounceMs);
  }
}
