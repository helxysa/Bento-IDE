import fs from 'node:fs/promises';

const TICK_MS = 200;
const CHUNK_BYTES = 256 * 1024;

export interface OutputPumpOptions {
  /** O Claude apagou o arquivo (comando acabou) e não há mais nada para ler. */
  readonly onSourceEnded: () => void;
  readonly tickMs?: number;
}

/**
 * Copia, ao vivo, a saída que o Claude grava para o arquivo que o terminal da aba mostra. Lê pelo
 * descritor aberto: o Claude apaga o arquivo ao terminar o comando e a leitura continua até o fim.
 */
export class OutputPump {
  private offset = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private reading: Promise<void> = Promise.resolve();
  private copied = 0;

  private constructor(
    private readonly source: fs.FileHandle,
    private readonly target: string,
    private readonly options: OutputPumpOptions
  ) {}

  /** null se o arquivo já sumiu (comando rápido demais): o fim usa o que o Claude recebeu. */
  public static async start(sourcePath: string, target: string, options: OutputPumpOptions): Promise<OutputPump | null> {
    const source = await fs.open(sourcePath, 'r').catch(() => null);
    if (!source) {
      return null;
    }
    const pump = new OutputPump(source, target, options);
    pump.timer = setInterval(() => pump.tick(), options.tickMs ?? TICK_MS);
    pump.tick();
    return pump;
  }

  /** Bytes copiados até agora. */
  public get bytes(): number {
    return this.copied;
  }

  /** O Claude ainda não apagou o arquivo: o comando segue rodando. */
  public async sourceAlive(): Promise<boolean> {
    return (await this.source.stat().catch(() => null))?.nlink !== 0;
  }

  /** Lê o que falta e solta o arquivo. */
  public async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.reading = this.reading.then(async () => void (await this.drain())).catch(() => undefined);
    await this.reading;
    await this.source.close().catch(() => undefined);
  }

  private tick(): void {
    this.reading = this.reading
      .then(async () => {
        const read = await this.drain();
        if (read === 0 && this.timer && (await this.source.stat()).nlink === 0) {
          this.options.onSourceEnded();
        }
      })
      .catch(() => undefined);
  }

  /** Copia tudo o que chegou desde a última leitura; devolve quantos bytes. */
  private async drain(): Promise<number> {
    let total = 0;
    for (;;) {
      const buffer = Buffer.alloc(CHUNK_BYTES);
      const { bytesRead } = await this.source.read(buffer, 0, CHUNK_BYTES, this.offset);
      if (bytesRead === 0) {
        return total;
      }
      this.offset += bytesRead;
      total += bytesRead;
      this.copied += bytesRead;
      await fs.appendFile(this.target, buffer.subarray(0, bytesRead), { mode: 0o600 });
    }
  }
}
