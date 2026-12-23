import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { type CommandHistoryEntryDto } from '../../../../shared/contracts/command-mirror-ipc';

/** Saída guardada por comando: o fim, que é onde fica o erro. */
const MAX_OUTPUT_BYTES = 200 * 1024;
/** Tudo o que a aba guarda; acima disso o comando mais antigo sai primeiro. */
const MAX_TAB_BYTES = 20 * 1024 * 1024;
const TAB_ID = /^[A-Za-z0-9_-]{1,100}$/;
const ENTRY_ID = /^[a-f0-9-]{36}$/;
const LIST_FILE = 'comandos.jsonl';

export type CommandRecord = Omit<CommandHistoryEntryDto, 'id' | 'truncated'>;

export interface CommandHistoryDeps {
  /** `<config do Bento>/command-history` (pasta 0700; arquivos 0600). */
  readonly root: string;
  /** Troca os valores de `<aba>/.bento/segredos.env` por `<segredo:CHAVE>` antes de gravar. */
  readonly scrub: (tabId: string, text: string) => Promise<string>;
  readonly maxOutputBytes?: number;
  readonly maxTabBytes?: number;
}

/**
 * Histórico dos comandos que o Claude rodou numa aba (o mesmo evento do espelho, nunca lido do
 * terminal). Fica fora do projeto e só na máquina; fechar a aba apaga tudo dela.
 */
export class CommandHistory {
  private writes: Promise<void> = Promise.resolve();

  public constructor(private readonly deps: CommandHistoryDeps) {}

  /** Grava um comando que terminou; falha aqui nunca chega ao comando nem ao terminal. */
  public record(tabId: string, record: CommandRecord, output: string): Promise<void> {
    this.writes = this.writes.then(() => this.write(tabId, record, output)).catch(() => undefined);
    return this.writes;
  }

  /** Do mais novo para o mais antigo. */
  public async list(tabId: string): Promise<CommandHistoryEntryDto[]> {
    const dir = this.dirOf(tabId);
    return dir ? (await this.readEntries(dir)).reverse() : [];
  }

  public async output(tabId: string, entryId: string): Promise<string | null> {
    const dir = this.dirOf(tabId);
    if (!dir || !ENTRY_ID.test(entryId)) {
      return null;
    }
    return fs.readFile(path.join(dir, `${entryId}.log`), 'utf8').catch(() => null);
  }

  /** Aba fechada: o histórico dela sai inteiro. */
  public async remove(tabId: string): Promise<void> {
    await this.writes;
    const dir = this.dirOf(tabId);
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }

  /** Na abertura do app: apaga o histórico de abas que não existem mais. */
  public async pruneExcept(openTabIds: ReadonlySet<string>): Promise<number> {
    const names = await fs.readdir(this.deps.root).catch(() => [] as string[]);
    const gone = names.filter((name) => !openTabIds.has(name));
    for (const name of gone) {
      await fs.rm(path.join(this.deps.root, name), { recursive: true, force: true });
    }
    return gone.length;
  }

  private dirOf(tabId: string): string | null {
    return TAB_ID.test(tabId) ? path.join(this.deps.root, tabId) : null;
  }

  private async write(tabId: string, record: CommandRecord, output: string): Promise<void> {
    const dir = this.dirOf(tabId);
    if (!dir) {
      return;
    }
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const max = this.deps.maxOutputBytes ?? MAX_OUTPUT_BYTES;
    const bytes = Buffer.from(await this.deps.scrub(tabId, output), 'utf8');
    const kept = bytes.length > max ? bytes.subarray(bytes.length - max) : bytes;
    const entry: CommandHistoryEntryDto = {
      ...record,
      command: await this.deps.scrub(tabId, record.command),
      id: crypto.randomUUID(),
      truncated: bytes.length > max
    };
    await fs.writeFile(path.join(dir, `${entry.id}.log`), kept, { mode: 0o600 });
    await fs.appendFile(path.join(dir, LIST_FILE), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    await this.enforceTabLimit(dir);
  }

  /** Acima do limite da aba, tira os comandos mais antigos (lista e saída). */
  private async enforceTabLimit(dir: string): Promise<void> {
    const entries = await this.readEntries(dir);
    const sizes = await Promise.all(entries.map(async (entry) => (await fs.stat(path.join(dir, `${entry.id}.log`)).catch(() => null))?.size ?? 0));
    let total = sizes.reduce((sum, size) => sum + size, 0);
    let drop = 0;
    while (total > (this.deps.maxTabBytes ?? MAX_TAB_BYTES) && drop < entries.length - 1) {
      total -= sizes[drop] ?? 0;
      drop += 1;
    }
    if (drop === 0) {
      return;
    }
    for (const entry of entries.slice(0, drop)) {
      await fs.rm(path.join(dir, `${entry.id}.log`), { force: true });
    }
    const rest = entries.slice(drop).map((entry) => `${JSON.stringify(entry)}\n`).join('');
    await fs.writeFile(path.join(dir, LIST_FILE), rest, { mode: 0o600 });
  }

  private async readEntries(dir: string): Promise<CommandHistoryEntryDto[]> {
    const text = await fs.readFile(path.join(dir, LIST_FILE), 'utf8').catch(() => '');
    return text.split('\n').flatMap((line) => {
      try {
        const parsed = JSON.parse(line) as CommandHistoryEntryDto;
        return typeof parsed.id === 'string' && ENTRY_ID.test(parsed.id) ? [parsed] : [];
      } catch {
        return [];
      }
    });
  }
}
