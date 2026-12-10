import os from 'node:os';
import path from 'node:path';
import { type ClaudeBinaryResolver, type JsonFileClaudeAccountRepository } from '../features/claude-accounts';
import { TmuxAgentProbe } from '../features/agents';
import { FileTouchLogAdapter } from '../features/code-review';
import { IdeMcpRuntime } from '../features/ide-mcp';
import { GetToolsSettingsUseCase, UpdateToolsSettingsUseCase } from '@bento/core-domain';
import { JsonFileToolsSettingsRepository, ToolsSettingsIpcController } from '../features/tools-settings';
import {
  ClaudeTerminalLauncher,
  type JsonFileTaskTabRepository,
  type LruWebContentsViewPool,
  type MemorySource,
  SharedProjectMemory,
  type TmuxCliSessionAdapter
} from '../features/task-tabs';
import { resolveEnvOrConfigFile } from './bentoPaths';
import { type BrowserPreviewWiring, buildBrowserPreview } from './buildBrowserPreview';

export interface ClaudeTerminalWiringDeps {
  readonly terminalGateway: TmuxCliSessionAdapter;
  readonly tmuxSocketPath: string;
  readonly binaryResolver: ClaudeBinaryResolver;
  readonly claudeRepo: JsonFileClaudeAccountRepository;
  readonly taskTabRepo: JsonFileTaskTabRepository;
  readonly viewPool: LruWebContentsViewPool;
  readonly mcpDirectory: string;
  /** Pasta dos perfis temporários do navegador headless de cada aba. */
  readonly browserProfileRoot: string;
  /** `tools-settings.json` (tela "Ferramentas"). */
  readonly toolsSettingsPath: string;
  /** `~/.config/bento/claude-memory`: memória do Claude compartilhada por projeto. */
  readonly claudeMemoryDir: string;
}

/** Liga o terminal do Claude Code ao servidor MCP do IDE (ferramentas que abrem arquivos etc.). */
export function buildClaudeTerminal(deps: ClaudeTerminalWiringDeps): {
  readonly claudeTerminal: ClaudeTerminalLauncher;
  readonly ideMcp: IdeMcpRuntime;
  readonly browserPreview: BrowserPreviewWiring;
  readonly toolsSettingsIpc: ToolsSettingsIpcController;
  /** Registro dos arquivos tocados pelo Claude (ordem da Revisão), um por pasta de aba. */
  readonly touchLog: FileTouchLogAdapter;
} {
  const touchLog = new FileTouchLogAdapter(resolveEnvOrConfigFile('BENTO_REVIEW_TOUCH_DIR', 'review-touches'));
  const toolsSettings = new JsonFileToolsSettingsRepository(deps.toolsSettingsPath);
  const browserPreview = buildBrowserPreview({
    taskTabRepo: deps.taskTabRepo,
    profileRoot: deps.browserProfileRoot,
    views: deps.viewPool,
    isEnabled: async () => (await toolsSettings.readOrDefault()).browserEnabled
  });
  const browser = browserPreview.registry;
  // Desligar o navegador fecha os que estão abertos; o Claude de cada aba deixa de usá-lo no ↺.
  const toolsSettingsIpc = new ToolsSettingsIpcController(
    new GetToolsSettingsUseCase(toolsSettings),
    new UpdateToolsSettingsUseCase(toolsSettings, async (settings) => {
      if (!settings.browserEnabled) {
        await browser.stopAll();
      }
    })
  );
  const ideMcp = new IdeMcpRuntime({
    directory: deps.mcpDirectory,
    bridge: { call: (tabId, method, params) => deps.viewPool.callIde(tabId, method, params) },
    resolveTab: async (tabId) => {
      const tab = await deps.taskTabRepo.findById(tabId);
      return tab ? { workspaceDirectory: tab.workspaceDirectory } : null;
    }
  });
  const probe = new TmuxAgentProbe(deps.tmuxSocketPath);
  const sharedMemory = new SharedProjectMemory({
    baseDir: deps.claudeMemoryDir,
    sources: () => claudeMemorySources(deps.claudeRepo)
  });
  const claudeTerminal = new ClaudeTerminalLauncher({
    prepareMemoryDirectory: (workspaceDirectory) => sharedMemory.prepare(workspaceDirectory),
    prepareHooks: (workspaceDirectory) => touchLog.hookSettings(workspaceDirectory),
    terminalGateway: deps.terminalGateway,
    sessionExists: (name) => deps.terminalGateway.hasSession(name),
    socketPath: deps.tmuxSocketPath,
    findClaudeBinary: () => deps.binaryResolver.findBinary('claude'),
    getActiveAccount: () => deps.claudeRepo.getActiveAccountSummary(),
    isClaudeRunning: async (name) => (await probe.probeAll([name])).get(name)?.claudeRunning === true,
    getToolsSettings: () => toolsSettings.readOrDefault(),
    prepareMcpConfig: async (tabId, options) => {
      if (!options.browser) {
        await browser.stop(tabId).catch(() => undefined);
        return ideMcp.writeConfigForTab(tabId, null);
      }
      // Sem Chromium ou porta ocupada: o Claude abre do mesmo jeito, só sem o navegador.
      const endpoint = await browser.ensure(tabId).catch(() => null);
      return ideMcp.writeConfigForTab(tabId, endpoint);
    }
  });
  return { claudeTerminal, ideMcp, browserPreview, toolsSettingsIpc, touchLog };
}

/** De onde vem a memória antiga: cada conta de login do Bento e a pasta padrão `~/.claude` (só leitura). */
async function claudeMemorySources(claudeRepo: JsonFileClaudeAccountRepository): Promise<MemorySource[]> {
  const accounts = (await claudeRepo.findAll()).flatMap((account) =>
    account.configDir ? [{ label: account.label.value, configDir: account.configDir }] : []
  );
  const defaultDir = process.env['CLAUDE_CONFIG_DIR']?.trim() || path.join(os.homedir(), '.claude');
  return [...accounts, { label: 'Claude padrão', configDir: defaultDir }];
}
