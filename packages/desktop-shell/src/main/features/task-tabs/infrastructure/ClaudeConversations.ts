import fs from 'node:fs/promises';
import { isFileNotFound } from '../../../shared/fsErrors';
import { writeJsonAtomically } from '../../../shared/jsonFile';

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Conversa do Claude de cada aba (`claude-conversations.json`, 0600): várias abas podem estar na
 * mesma pasta, e o `--continue` pegaria a conversa mais recente da pasta, talvez de outra aba.
 * O Bento abre com `--session-id` e acompanha o id pelo hook (o `/clear` troca a conversa).
 * Guarda só o id (nunca título ou conteúdo, R18).
 */
export class ClaudeConversations {
  private cache: Record<string, string> | null = null;
  private writes: Promise<void> = Promise.resolve();

  public constructor(private readonly file: string) {}

  public async get(tabId: string): Promise<string | null> {
    return (await this.read())[tabId] ?? null;
  }

  /** Id inválido é ignorado; grava só quando muda. */
  public set(tabId: string, sessionId: string): Promise<void> {
    this.writes = this.writes
      .then(async () => {
        const current = await this.read();
        if (!SESSION_ID.test(sessionId) || current[tabId] === sessionId) {
          return;
        }
        this.cache = { ...current, [tabId]: sessionId };
        await writeJsonAtomically(this.file, { version: 1, tabs: this.cache });
      })
      .catch(() => undefined);
    return this.writes;
  }

  /** Corpo de qualquer hook do Claude da aba: o `session_id` é a conversa que está aberta agora. */
  public observe(tabId: string, body: unknown): void {
    const sessionId = (body as { session_id?: unknown } | null)?.session_id;
    if (typeof sessionId === 'string') {
      void this.set(tabId, sessionId);
    }
  }

  /** Aba fechada não volta: o id dela sai. */
  public async forgetExcept(openTabIds: ReadonlySet<string>): Promise<void> {
    const current = await this.read();
    const kept = Object.fromEntries(Object.entries(current).filter(([tabId]) => openTabIds.has(tabId)));
    if (Object.keys(kept).length !== Object.keys(current).length) {
      this.cache = kept;
      await writeJsonAtomically(this.file, { version: 1, tabs: kept });
    }
  }

  private async read(): Promise<Record<string, string>> {
    if (this.cache) {
      return this.cache;
    }
    try {
      const parsed = JSON.parse(await fs.readFile(this.file, 'utf-8')) as { tabs?: unknown };
      const tabs = typeof parsed.tabs === 'object' && parsed.tabs !== null ? (parsed.tabs as Record<string, unknown>) : {};
      this.cache = Object.fromEntries(Object.entries(tabs).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && SESSION_ID.test(entry[1])));
    } catch (error: unknown) {
      if (!isFileNotFound(error) && !(error instanceof SyntaxError)) {
        throw error;
      }
      this.cache = {};
    }
    return this.cache;
  }
}
