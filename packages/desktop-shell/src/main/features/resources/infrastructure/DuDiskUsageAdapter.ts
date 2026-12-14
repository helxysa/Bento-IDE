import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { type DiskUsageGateway, type DiskUsageRequest } from '@bento/core-domain';

const execFileAsync = promisify(execFile);
const CACHE_MS = 5 * 60_000;

/** `du -sk` imprime "<KiB>\t<pasta>"; devolve bytes. */
export function parseDuKilobytes(output: string): number | null {
  const kib = Number(/^(\d+)\s/.exec(output.trim())?.[1] ?? NaN);
  return Number.isFinite(kib) ? kib * 1024 : null;
}

interface CacheEntry {
  readonly bytes: number | null;
  readonly measuredAt: number;
}

/**
 * Disco de cada pasta com `du`, sem seguir links (node_modules e .venv compartilhados não contam)
 * e sem sair do sistema de arquivos. Só mede quando pedido (tela aberta), uma pasta por vez, e
 * guarda o resultado por 5 minutos; enquanto mede, devolve o valor antigo ou null.
 */
export class DuDiskUsageAdapter implements DiskUsageGateway {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly queue = new Map<string, DiskUsageRequest>();
  private running = false;

  public constructor(
    private readonly duBinary: string = '/usr/bin/du',
    private readonly now: () => number = Date.now
  ) {}

  public async sizesOf(requests: ReadonlyArray<DiskUsageRequest>): Promise<ReadonlyMap<string, number | null>> {
    const result = new Map<string, number | null>();
    for (const request of requests) {
      const key = this.keyOf(request);
      const cached = this.cache.get(key);
      result.set(request.directory, cached?.bytes ?? null);
      if (!cached || this.now() - cached.measuredAt > CACHE_MS) {
        this.queue.set(key, request);
      }
    }
    void this.drain();
    return result;
  }

  /** Espera a fila esvaziar (testes). */
  public async idle(): Promise<void> {
    while (this.running || this.queue.size > 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  private keyOf(request: DiskUsageRequest): string {
    return JSON.stringify([request.directory, [...request.exclude].sort()]);
  }

  private async drain(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      for (let next = this.queue.entries().next(); !next.done; next = this.queue.entries().next()) {
        const [key, request] = next.value;
        this.queue.delete(key);
        this.cache.set(key, { bytes: await this.measure(request), measuredAt: this.now() });
      }
    } finally {
      this.running = false;
    }
  }

  private async measure(request: DiskUsageRequest): Promise<number | null> {
    const excludes = request.exclude.map((dir) => `--exclude=${dir}`);
    try {
      const { stdout } = await execFileAsync(this.duBinary, ['-sk', '-x', ...excludes, request.directory], { timeout: 120_000 });
      return parseDuKilobytes(stdout);
    } catch (error: unknown) {
      // Sem permissão em alguma subpasta o du sai com erro, mas imprime o total do que leu.
      const stdout = (error as { stdout?: unknown }).stdout;
      return typeof stdout === 'string' ? parseDuKilobytes(stdout) : null;
    }
  }
}
