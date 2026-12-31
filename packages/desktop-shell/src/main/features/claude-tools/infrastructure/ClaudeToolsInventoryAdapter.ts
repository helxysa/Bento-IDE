import fs from 'node:fs/promises';
import path from 'node:path';
import {
  type ClaudeMcpTool,
  type ClaudePluginTool,
  type ClaudeSkillTool,
  type ClaudeToolsInventory,
  type ClaudeToolsInventoryReader,
  type ClaudeToolsTarget
} from '@bento/core-domain';
import { type JsonObject, MARKETPLACES_FILE, objectOf, readJsonObject, readManifest, REGISTRY_FILE, samePlace } from './claudeConfigFiles';

export interface ClaudeToolsInventoryOptions {
  /** `~/.claude` e `~/.claude.json` da pessoa: só leitura. */
  readonly userDir: string;
  readonly userJson: string;
  /** Pastas de config das contas de login do Bento. */
  readonly accountDirs: () => Promise<ReadonlyArray<string>>;
  readonly projectOf: (workspaceDirectory: string) => Promise<string>;
}

interface Origin {
  readonly dir: string;
  readonly json: string;
  /** O que o próprio Bento copiou para lá não conta como instalado ali. */
  readonly ownPlugins: ReadonlySet<string>;
  readonly ownSkills: ReadonlySet<string>;
}

/** O Bento tem o próprio servidor de cada aba. */
const BENTO_SERVERS = new Set(['bento-ide', 'bento-browser']);
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

const version = (entry: JsonObject): string => String(entry['version'] ?? '');
const newer = (a: JsonObject, b: JsonObject): boolean => version(a).localeCompare(version(b), undefined, { numeric: true }) > 0;

/** Entrada de usuário vale em todo projeto; a de projeto, só no projeto dela. */
function entriesFor(value: unknown, places: ReadonlySet<string>): JsonObject[] {
  const entries = Array.isArray(value) ? value.map(objectOf) : [];
  return entries.filter((entry) => entry['scope'] === 'user' || [...places].some((place) => samePlace(place, String(entry['projectPath']))));
}

/** O que o `.claude.json` guarda sobre uma pasta. */
const projectEntry = (projects: unknown, place: string): JsonObject =>
  Object.assign({}, ...Object.entries(objectOf(projects)).filter(([key]) => samePlace(key, place)).map(([, value]) => objectOf(value))) as JsonObject;

const withProjectFile = (configured: ClaudeMcpTool[], fromFile: ClaudeMcpTool[]): ClaudeMcpTool[] => [
  ...configured,
  ...fromFile.filter((mcp) => !configured.some((known) => known.name === mcp.name))
];

export class ClaudeToolsInventoryAdapter implements ClaudeToolsInventoryReader {
  public constructor(private readonly options: ClaudeToolsInventoryOptions) {}

  public projectOf(workspaceDirectory: string): Promise<string> {
    return this.options.projectOf(workspaceDirectory);
  }

  public async read(target: ClaudeToolsTarget): Promise<ClaudeToolsInventory> {
    const warnings: string[] = [];
    const root = await this.projectOf(target.workspaceDirectory);
    const places = new Set([root, target.workspaceDirectory]);
    const origins = await this.origins();
    const [plugins, skills, mcps, marketplaces] = await Promise.all([
      this.plugins(origins, places, warnings),
      this.skills(origins),
      this.mcps(origins, places, warnings).then(async (list) => withProjectFile(list, await this.approvedFileMcps(origins, root, warnings))),
      this.marketplaces(origins)
    ]);
    return { plugins, skills, mcps, marketplaces, warnings: [...new Set(warnings)] };
  }

  /** A da pessoa vem primeiro: em nome repetido, é ela que vale. */
  private async origins(): Promise<Origin[]> {
    const accounts = await this.options.accountDirs();
    const user: Origin = { dir: this.options.userDir, json: this.options.userJson, ownPlugins: new Set(), ownSkills: new Set() };
    const others = await Promise.all(
      accounts.map(async (dir) => {
        const manifest = await readManifest(dir);
        return { dir, json: path.join(dir, '.claude.json'), ownPlugins: new Set(manifest.plugins), ownSkills: new Set(manifest.skills) };
      })
    );
    return [user, ...others];
  }

  private async plugins(origins: Origin[], places: ReadonlySet<string>, warnings: string[]): Promise<ClaudePluginTool[]> {
    const found = new Map<string, JsonObject>();
    for (const origin of origins) {
      const registry = objectOf((await readJsonObject(path.join(origin.dir, REGISTRY_FILE), warnings))?.['plugins']);
      for (const [id, value] of Object.entries(registry)) {
        const entries = origin.ownPlugins.has(id) ? [] : entriesFor(value, places);
        entries.forEach((entry) => (!found.has(id) || newer(entry, found.get(id) ?? {}) ? found.set(id, entry) : undefined));
      }
    }
    const enabled = await this.enabledPlugins(origins, places, warnings);
    return [...found].map(([id, entry]) => ({ id, entry, enabled: enabled.get(id) === true }));
  }

  /** Da menor para a maior precedência: contas, usuário e, por cima, a configuração do projeto. */
  private async enabledPlugins(origins: Origin[], places: ReadonlySet<string>, warnings: string[]): Promise<Map<string, unknown>> {
    const files = [...origins].reverse().map((origin) => path.join(origin.dir, 'settings.json'));
    for (const place of places) {
      files.push(path.join(place, '.claude', 'settings.json'), path.join(place, '.claude', 'settings.local.json'));
    }
    const enabled = new Map<string, unknown>();
    for (const file of files) {
      const settings = await readJsonObject(file, warnings);
      Object.entries(objectOf(settings?.['enabledPlugins'])).forEach(([id, value]) => enabled.set(id, value));
    }
    return enabled;
  }

  private async skills(origins: Origin[]): Promise<ClaudeSkillTool[]> {
    const found = new Map<string, string>();
    for (const origin of origins) {
      const base = path.join(origin.dir, 'skills');
      for (const name of await fs.readdir(base).catch(() => [])) {
        const directory = path.join(base, name);
        const usable = SAFE_NAME.test(name) && !origin.ownSkills.has(name) && !found.has(name);
        if (usable && (await fs.stat(path.join(directory, 'SKILL.md')).then(() => true, () => false))) {
          found.set(name, directory);
        }
      }
    }
    return [...found].map(([name, directory]) => ({ name, directory }));
  }

  private async mcps(origins: Origin[], places: ReadonlySet<string>, warnings: string[]): Promise<ClaudeMcpTool[]> {
    const found = new Map<string, JsonObject>();
    for (const origin of origins) {
      const json = (await readJsonObject(origin.json, warnings)) ?? {};
      // O do projeto (escopo local) vence o do usuário.
      const scopes = [...[...places].map((place) => objectOf(projectEntry(json['projects'], place)['mcpServers'])), objectOf(json['mcpServers'])];
      for (const [name, config] of scopes.flatMap((scope) => Object.entries(scope))) {
        if (!found.has(name) && !BENTO_SERVERS.has(name) && SAFE_NAME.test(name)) {
          found.set(name, objectOf(config));
        }
      }
    }
    return [...found].map(([name, config]) => ({ name, config }));
  }

  /**
   * `.mcp.json` da raiz do projeto, só os servidores que a pessoa já aprovou em alguma conta: valem na
   * worktree (onde o arquivo fora do git não existe) e nas outras contas, sem perguntar de novo.
   */
  private async approvedFileMcps(origins: Origin[], root: string, warnings: string[]): Promise<ClaudeMcpTool[]> {
    const servers = objectOf((await readJsonObject(path.join(root, '.mcp.json'), warnings))?.['mcpServers']);
    const sources = await Promise.all([
      ...origins.map(async (origin) => projectEntry((await readJsonObject(origin.json))?.['projects'], root)),
      readJsonObject(path.join(root, '.claude', 'settings.local.json')).then((settings) => settings ?? {})
    ]);
    const approved = new Set(sources.flatMap((source) => (Array.isArray(source['enabledMcpjsonServers']) ? source['enabledMcpjsonServers'] : [])));
    const all = sources.some((source) => source['enableAllProjectMcpServers'] === true);
    return Object.entries(servers)
      .filter(([name]) => SAFE_NAME.test(name) && (all || approved.has(name)))
      .map(([name, config]) => ({ name, config: objectOf(config) }));
  }

  private async marketplaces(origins: Origin[]): Promise<Record<string, unknown>> {
    const all = await Promise.all(origins.map((origin) => readJsonObject(path.join(origin.dir, MARKETPLACES_FILE))));
    return Object.assign({}, ...all.reverse()) as Record<string, unknown>;
  }
}
