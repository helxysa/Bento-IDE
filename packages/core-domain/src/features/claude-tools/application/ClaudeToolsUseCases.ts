import { canReopenClaude } from '../domain/ClaudeReopenPolicy';
import { claudeToolKey, type ClaudeToolKind, type ClaudeToolsPlan, planClaudeTools } from '../domain/ClaudeTools';
import {
  type AccountToolsProjection,
  type ClaudeSessionReader,
  type ClaudeToolChoicesRepository,
  type ClaudeToolsInventoryReader,
  type OpenClaudeSession,
  type ClaudeToolsStampRepository,
  type ClaudeToolsTarget
} from '../domain/ClaudeToolsPorts';
import { type ClaudeToolDto, type ClaudeToolsDto } from './ClaudeToolsDto';

export interface ClaudeToolsDeps {
  readonly inventory: ClaudeToolsInventoryReader;
  readonly projection: AccountToolsProjection;
  readonly choices: ClaudeToolChoicesRepository;
  readonly stamps: ClaudeToolsStampRepository;
}

export interface PreparedClaudeTools extends ClaudeToolsPlan {
  readonly mcpConfigFile: string | null;
  readonly warnings: ReadonlyArray<string>;
}

/** Aplica na conta e devolve o que o Claude da aba recebe; usado antes de cada abertura. */
export class PrepareClaudeToolsUseCase {
  public constructor(private readonly deps: ClaudeToolsDeps) {}

  public async execute(tabId: string, target: ClaudeToolsTarget): Promise<PreparedClaudeTools> {
    const inventory = await this.deps.inventory.read(target);
    const failed = target.configDir === null ? [] : await this.deps.projection.apply(target.configDir, inventory);
    const off = await this.deps.choices.readOff(await this.deps.inventory.projectOf(target.workspaceDirectory));
    const plan = planClaudeTools(inventory, off);
    const mcpConfigFile = await this.deps.stamps.writeMcpConfig(tabId, plan.mcpServers);
    return { ...plan, mcpConfigFile, warnings: [...inventory.warnings, ...failed] };
  }
}

export interface ClaudeToolsTab {
  readonly id: string;
  readonly tmuxSessionName: string;
  readonly workspaceDirectory: string;
}

/** Diz se o Claude aberto na aba já nasceu com as extensões de agora. */
async function isOutdated(deps: ClaudeToolsDeps, tabId: string, target: ClaudeToolsTarget): Promise<boolean> {
  const off = await deps.choices.readOff(await deps.inventory.projectOf(target.workspaceDirectory));
  const { fingerprint } = planClaudeTools(await deps.inventory.read(target), off);
  return !(await deps.stamps.isCurrent(tabId, fingerprint));
}

export class GetClaudeToolsUseCase {
  public constructor(
    private readonly deps: ClaudeToolsDeps & {
      readonly sessions: ClaudeSessionReader;
      readonly findTab: (tabId: string) => Promise<ClaudeToolsTab | null>;
      readonly activeConfigDir: (tabId: string) => Promise<string | null>;
      readonly blocksCompetingBrowsers?: (() => Promise<boolean>) | undefined;
      /** O Claude não respeitou a negação na subida (CLI antigo ou política da organização). */
      readonly onDenialIgnored?: (tabId: string) => void;
    }
  ) {}

  public async execute(tabId: string): Promise<ClaudeToolsDto> {
    const tab = await this.deps.findTab(tabId);
    if (!tab) {
      throw new Error('Aba não encontrada.');
    }
    const session = await this.deps.sessions.read(tab.tmuxSessionName);
    const configDir = session ? session.configDir : await this.deps.activeConfigDir(tabId);
    const target = { workspaceDirectory: tab.workspaceDirectory, configDir };
    const inventory = await this.deps.inventory.read(target);
    const off = await this.deps.choices.readOff(await this.deps.inventory.projectOf(tab.workspaceDirectory));
    const item = (kind: ClaudeToolKind, name: string, enabled = true): ClaudeToolDto => ({ kind, name, enabled: enabled && !off.has(claudeToolKey(kind, name)) });
    return {
      items: [
        ...inventory.plugins.map((plugin) => item('plugin', plugin.id, plugin.enabled)),
        ...inventory.skills.map((skill) => item('skill', skill.name)),
        ...inventory.mcps.map((mcp) => item('mcp', mcp.name))
      ],
      warnings: [...inventory.warnings, ...(await this.denialWarnings(tabId, session))],
      claudeOutdated: session !== null && (await isOutdated(this.deps, tabId, target))
    };
  }

  private async denialWarnings(tabId: string, session: OpenClaudeSession | null): Promise<ReadonlyArray<string>> {
    if (!session?.projectBrowser || !(await this.deps.blocksCompetingBrowsers?.())) {
      return [];
    }
    const running = 'O Playwright do projeto está rodando nesta aba e gastando memória.';
    if (!session.denialPassed) {
      return [`${running} Este Claude abriu antes do bloqueio: reabra com ↺.`];
    }
    this.deps.onDenialIgnored?.(tabId);
    return [`${running} O bloqueio não pegou este servidor.`];
  }
}

export class SetClaudeToolUseCase {
  public constructor(
    private readonly deps: ClaudeToolsDeps & { readonly findTab: (tabId: string) => Promise<ClaudeToolsTab | null> }
  ) {}

  public async execute(tabId: string, kind: ClaudeToolKind, name: string, enabled: boolean): Promise<void> {
    const tab = await this.deps.findTab(tabId);
    if (!tab) {
      throw new Error('Aba não encontrada.');
    }
    await this.deps.choices.setEnabled(await this.deps.inventory.projectOf(tab.workspaceDirectory), claudeToolKey(kind, name), enabled);
  }
}

/**
 * Passada periódica pelas abas abertas: a que ficou com extensões antigas e está parada reabre o
 * Claude na mesma conversa. Falha numa aba não segura as outras.
 */
export class ReopenOutdatedClaudesUseCase {
  public constructor(
    private readonly deps: ClaudeToolsDeps & {
      readonly sessions: ClaudeSessionReader;
      readonly listTabs: () => Promise<ReadonlyArray<ClaudeToolsTab>>;
      readonly reopen: (tab: ClaudeToolsTab, configDir: string | null) => Promise<void>;
      readonly onFailure: (tabId: string, error: unknown) => void;
      readonly nowSec: () => number;
    }
  ) {}

  public async execute(): Promise<string[]> {
    const reopened: string[] = [];
    for (const tab of await this.deps.listTabs()) {
      try {
        if (await this.reopenIfReady(tab)) {
          reopened.push(tab.id);
        }
      } catch (error: unknown) {
        this.deps.onFailure(tab.id, error);
      }
    }
    return reopened;
  }

  private async reopenIfReady(tab: ClaudeToolsTab): Promise<boolean> {
    const session = await this.deps.sessions.read(tab.tmuxSessionName);
    if (!session || !canReopenClaude(session, this.deps.nowSec())) {
      return false;
    }
    if (!(await isOutdated(this.deps, tab.id, { workspaceDirectory: tab.workspaceDirectory, configDir: session.configDir }))) {
      return false;
    }
    if (await this.deps.sessions.isRunningCommand(tab.tmuxSessionName)) {
      return false;
    }
    await this.deps.reopen(tab, session.configDir);
    return true;
  }
}
