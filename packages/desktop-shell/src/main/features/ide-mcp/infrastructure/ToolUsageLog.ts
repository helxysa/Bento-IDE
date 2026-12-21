import { promises as fs } from 'node:fs';
import path from 'node:path';

const FLUSH_MS = 5000;
/** Duas chamadas seguidas contam como sequência só se vierem perto uma da outra. */
const SEQUENCE_GAP_MS = 120_000;

export interface ToolUsageSnapshot {
  readonly calls: Readonly<Record<string, number>>;
  /** "a > b": quantas vezes b veio logo depois de a, na mesma aba. */
  readonly sequences: Readonly<Record<string, number>>;
  /** Caracteres somados das respostas, por ferramenta (~4 por token); só quando medido. */
  readonly bytes?: Readonly<Record<string, number>>;
}

/**
 * Contagem das ferramentas do bento-ide e das sequências mais comuns, para decidir quais virar
 * ferramenta composta. Só nomes de ferramenta: nenhum argumento, caminho ou conteúdo (R18).
 */
export class ToolUsageLog {
  private calls: Record<string, number> = {};
  private sequences: Record<string, number> = {};
  private bytes: Record<string, number> = {};
  private readonly last = new Map<string, { readonly name: string; readonly at: number }>();
  private loaded: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  public constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now
  ) {}

  public record(tabId: string, name: string, bytes?: number): void {
    const at = this.now();
    void this.load().then(() => {
      this.calls[name] = (this.calls[name] ?? 0) + 1;
      if (bytes !== undefined) {
        this.bytes[name] = (this.bytes[name] ?? 0) + bytes;
      }
      const previous = this.last.get(tabId);
      if (previous && at - previous.at <= SEQUENCE_GAP_MS) {
        const key = `${previous.name} > ${name}`;
        this.sequences[key] = (this.sequences[key] ?? 0) + 1;
      }
      this.last.set(tabId, { name, at });
      this.timer ??= setTimeout(() => void this.flush(), FLUSH_MS);
    });
  }

  public async snapshot(): Promise<ToolUsageSnapshot> {
    await this.load();
    const measured = Object.keys(this.bytes).length > 0 ? { bytes: { ...this.bytes } } : {};
    return { calls: { ...this.calls }, sequences: { ...this.sequences }, ...measured };
  }

  public async flush(): Promise<void> {
    this.timer = null;
    await fs.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
    await fs.writeFile(this.file, JSON.stringify(await this.snapshot(), null, 2), { mode: 0o600 }).catch(() => undefined);
  }

  private load(): Promise<void> {
    this.loaded ??= fs
      .readFile(this.file, 'utf8')
      .then((raw) => {
        const saved = JSON.parse(raw) as Partial<ToolUsageSnapshot>;
        this.calls = { ...(saved.calls ?? {}) };
        this.sequences = { ...(saved.sequences ?? {}) };
        this.bytes = { ...(saved.bytes ?? {}) };
      })
      .catch(() => undefined);
    return this.loaded;
  }
}
