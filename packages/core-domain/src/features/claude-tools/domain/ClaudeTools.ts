/** O que a pessoa instalou (no usuário dela ou numa conta do Bento) e que toda aba deve enxergar. */
export interface ClaudePluginTool {
  readonly id: string;
  /** Entrada do registro de plugins do CLI, repassada como está. */
  readonly entry: Readonly<Record<string, unknown>>;
  /** Ligado por padrão neste projeto (usuário, contas e configuração do projeto). */
  readonly enabled: boolean;
}

export interface ClaudeSkillTool {
  readonly name: string;
  readonly directory: string;
}

export interface ClaudeMcpTool {
  readonly name: string;
  readonly config: Readonly<Record<string, unknown>>;
}

export interface ClaudeToolsInventory {
  readonly plugins: ReadonlyArray<ClaudePluginTool>;
  readonly skills: ReadonlyArray<ClaudeSkillTool>;
  readonly mcps: ReadonlyArray<ClaudeMcpTool>;
  readonly marketplaces: Readonly<Record<string, unknown>>;
  /** O que não deu para ler ou aplicar, para aparecer na tela. */
  readonly warnings: ReadonlyArray<string>;
}

export type ClaudeToolKind = 'plugin' | 'skill' | 'mcp';

export const claudeToolKey = (kind: ClaudeToolKind, name: string): string => `${kind}:${name}`;

/** O que o Claude de uma aba recebe ao abrir, já com as escolhas do projeto. */
export interface ClaudeToolsPlan {
  /** Entra no `--settings` da aba. */
  readonly settings: Readonly<Record<string, unknown>>;
  /** Servidores do `--mcp-config` extra da aba. */
  readonly mcpServers: Readonly<Record<string, unknown>>;
  /** Muda quando algo que o Claude só lê ao abrir muda; vazio quando não há nada a levar. */
  readonly fingerprint: string;
}

const byName = <T>(items: ReadonlyArray<T>, key: (item: T) => string): T[] => [...items].sort((a, b) => key(a).localeCompare(key(b)));

function settingsOf(inventory: ClaudeToolsInventory, off: ReadonlySet<string>): Record<string, unknown> {
  const plugins = byName(inventory.plugins, (plugin) => plugin.id).map((plugin) => [plugin.id, plugin.enabled && !off.has(claudeToolKey('plugin', plugin.id))] as const);
  const skillsOff = inventory.skills.filter((skill) => off.has(claudeToolKey('skill', skill.name))).map((skill) => [skill.name, 'off'] as const);
  // MCP que a conta já tem nativo não sai por omissão: as ferramentas dele são negadas.
  const denied = inventory.mcps.filter((mcp) => off.has(claudeToolKey('mcp', mcp.name))).map((mcp) => `mcp__${mcp.name}`);
  return {
    ...(plugins.length > 0 ? { enabledPlugins: Object.fromEntries(plugins) } : {}),
    ...(skillsOff.length > 0 ? { skillOverrides: Object.fromEntries(skillsOff) } : {}),
    ...(denied.length > 0 ? { permissions: { deny: denied.sort() } } : {})
  };
}

export function planClaudeTools(inventory: ClaudeToolsInventory, off: ReadonlySet<string>): ClaudeToolsPlan {
  const settings = settingsOf(inventory, off);
  const mcps = byName(inventory.mcps, (mcp) => mcp.name).filter((mcp) => !off.has(claudeToolKey('mcp', mcp.name)));
  const mcpServers = Object.fromEntries(mcps.map((mcp) => [mcp.name, mcp.config]));
  const versions = byName(inventory.plugins, (plugin) => plugin.id).map((plugin) => [plugin.id, plugin.entry['version'] ?? null]);
  const skills = inventory.skills.map((skill) => skill.name).sort();
  const empty = versions.length === 0 && skills.length === 0 && mcps.length === 0 && Object.keys(settings).length === 0;
  return { settings, mcpServers, fingerprint: empty ? '' : JSON.stringify([settings, mcpServers, versions, skills]) };
}
