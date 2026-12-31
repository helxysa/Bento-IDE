import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { type ClaudeToolsStampRepository } from '@bento/core-domain';
import { writeJsonAtomically } from '../../../shared/jsonFile';
import { pruneTabFiles, TAB_ID_PATTERN } from '../../../shared/tabFiles';
import { objectOf, readJsonObject } from './claudeConfigFiles';

const SAFE_TAB = /^[A-Za-z0-9_-]{1,128}$/;
const MCP_FILE = new RegExp(`^mcp-(${TAB_ID_PATTERN})\\.json$`);
/** A marca guardada é só o resumo: a configuração de um MCP pode ter token. */
const digest = (fingerprint: string): string => (fingerprint === '' ? '' : crypto.createHash('sha256').update(fingerprint).digest('hex'));

/** Com que extensões o Claude de cada aba nasceu, e o `--mcp-config` extra dela (0600). */
export class JsonFileToolStampsRepository implements ClaudeToolsStampRepository {
  private queue: Promise<unknown> = Promise.resolve();

  public constructor(private readonly directory: string) {}

  public async isCurrent(tabId: string, fingerprint: string): Promise<boolean> {
    const stamp = objectOf((await readJsonObject(this.stampFile()))?.['tabs'])[tabId];
    return typeof stamp === 'string' ? stamp === digest(fingerprint) : fingerprint === '';
  }

  public write(tabId: string, fingerprint: string): Promise<void> {
    const run = this.queue.then(async () => {
      const tabs = objectOf((await readJsonObject(this.stampFile()))?.['tabs']);
      await writeJsonAtomically(this.stampFile(), { version: 1, tabs: { ...tabs, [tabId]: digest(fingerprint) } });
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  public async writeMcpConfig(tabId: string, servers: Readonly<Record<string, unknown>>): Promise<string | null> {
    if (!SAFE_TAB.test(tabId)) {
      return null;
    }
    const file = path.join(this.directory, `mcp-${tabId}.json`);
    if (Object.keys(servers).length === 0) {
      await fs.rm(file, { force: true });
      return null;
    }
    await writeJsonAtomically(file, { mcpServers: servers });
    return file;
  }

  public removeTab(tabId: string): Promise<void> {
    return pruneTabFiles(this.directory, MCP_FILE, (id) => id !== tabId);
  }

  /** Na abertura; lista vazia pode ser registro ausente, e aí nada sai. */
  public async pruneExcept(openTabIds: ReadonlySet<string>): Promise<void> {
    if (openTabIds.size > 0) {
      await pruneTabFiles(this.directory, MCP_FILE, (id) => openTabIds.has(id));
    }
  }

  private stampFile(): string {
    return path.join(this.directory, 'launches.json');
  }
}
