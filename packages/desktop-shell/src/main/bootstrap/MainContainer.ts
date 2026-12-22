import os from 'node:os';
import path from 'node:path';
import { DEFAULT_MAX_ACTIVE_VIEWS, LOW_MEMORY_MAX_ACTIVE_VIEWS, LruViewSlotPolicy } from '@bento/core-domain';
import { type BrowserWindow } from 'electron';
import { type AgentsIpcController } from '../features/agents';
import { type ResourcesIpcController } from '../features/resources';
import { BentoChatIpcController } from '../features/chat-ux';
import {
  type ClaudeAccountIpcController,
  ClaudeBinaryResolver,
  JsonFileClaudeAccountRepository
} from '../features/claude-accounts';
import { type ChangedFilesFeed, type CodeReviewIpcController } from '../features/code-review';
import { BentoDiagnosticsLogger, DiagnosticsIpcController } from '../features/diagnostics';
import { type IdeMcpRuntime } from '../features/ide-mcp';
import {
  type ClaudeHibernation,
  GitCliWorktreeAdapter,
  JsonFileTaskTabRepository,
  LruWebContentsViewPool,
  resolveDefaultTmuxSocketPath,
  TheiaBackendProcessManager,
  TmuxCliSessionAdapter
} from '../features/task-tabs';
import { type ToolsSettingsIpcController } from '../features/tools-settings';
import {
  CryptoIdGenerator,
  JsonFileWorkspaceRepository,
  type WorkspaceIpcController
} from '../features/workspaces';
import { resolveBentoPaths, resolveEnvOrConfigFile, resolveTheiaAppDir } from './bentoPaths';
import { buildAgents } from './buildAgents';
import { type BrowserPreviewWiring } from './buildBrowserPreview';
import { buildClaudeAccounts } from './buildClaudeAccounts';
import { buildClaudeTerminal } from './buildClaudeTerminal';
import { type CommandMirrorIpcController } from '../features/command-mirror';
import { buildChangedFileBaseIpc, buildChangedFilesFeed, buildCodeReview } from './buildCodeReview';
import { buildTaskTabs, type TaskTabsIpc } from './buildTaskTabs';
import { buildWorkspaces } from './buildWorkspaces';

export class MainContainer {
  public readonly logger: BentoDiagnosticsLogger;
  private readonly ideMcp: IdeMcpRuntime;
  private readonly workspaceIpcController: WorkspaceIpcController;
  private readonly taskTabIpcController: TaskTabsIpc;
  private readonly claudeAccountIpcController: ClaudeAccountIpcController;
  private readonly codeReviewIpcController: CodeReviewIpcController;
  private readonly changedFiles: ChangedFilesFeed;
  private readonly chatIpcController: BentoChatIpcController;
  private readonly diagnosticsIpcController: DiagnosticsIpcController;
  private readonly agentsIpcController: AgentsIpcController;
  private readonly resourcesIpcController: ResourcesIpcController;
  private readonly commandMirrorIpc: CommandMirrorIpcController;
  private readonly browserPreview: BrowserPreviewWiring;
  private readonly toolsSettingsIpc: ToolsSettingsIpcController;
  private readonly theiaBackend: TheiaBackendProcessManager;
  private readonly viewPool: LruWebContentsViewPool;
  private readonly claudeHibernation: ClaudeHibernation;

  public constructor() {
    const idGenerator = new CryptoIdGenerator();
    const paths = resolveBentoPaths();
    this.logger = new BentoDiagnosticsLogger(paths.logPath);
    this.diagnosticsIpcController = new DiagnosticsIpcController(this.logger);

    const workspaceRepo = new JsonFileWorkspaceRepository(paths.registryPath);

    const tmuxSocketPath = resolveDefaultTmuxSocketPath();
    const taskTabRepo = new JsonFileTaskTabRepository(paths.tabsPath);
    const terminalGateway = new TmuxCliSessionAdapter(tmuxSocketPath);
    this.theiaBackend = new TheiaBackendProcessManager(resolveTheiaAppDir(), paths.tabsPath, tmuxSocketPath, paths.claudeAccountsPath);
    this.viewPool = new LruWebContentsViewPool(path.join(__dirname, '../preload/ideView.js'));

    const claudeRepo = new JsonFileClaudeAccountRepository(paths.claudeAccountsPath);
    const binaryResolver = new ClaudeBinaryResolver();
    const { claudeTerminal, ideMcp, browserPreview, toolsSettingsIpc, touchLog, tabClaims, claudeHibernation, resourcesIpc, commandMirrorIpc } = buildClaudeTerminal({
      terminalGateway,
      tmuxSocketPath,
      binaryResolver,
      claudeRepo,
      taskTabRepo,
      workspaceRepo,
      viewPool: this.viewPool,
      mcpDirectory: resolveEnvOrConfigFile('BENTO_MCP_DIR', 'mcp'),
      browserProfileRoot: resolveEnvOrConfigFile('BENTO_BROWSER_DIR', 'browser'),
      toolsSettingsPath: resolveEnvOrConfigFile('BENTO_TOOLS_SETTINGS_PATH', 'tools-settings.json'),
      claudeMemoryDir: resolveEnvOrConfigFile('BENTO_CLAUDE_MEMORY_DIR', 'claude-memory')
    });
    this.browserPreview = browserPreview;
    this.toolsSettingsIpc = toolsSettingsIpc;
    this.ideMcp = ideMcp;
    this.resourcesIpcController = resourcesIpc;
    this.commandMirrorIpc = commandMirrorIpc;
    this.claudeHibernation = claudeHibernation;

    const taskTabs = buildTaskTabs({
      taskTabRepo,
      worktreeGateway: new GitCliWorktreeAdapter(),
      terminalGateway,
      lruPolicy: new LruViewSlotPolicy(DEFAULT_MAX_ACTIVE_VIEWS, viewLimitByFreeMemory),
      idGenerator,
      theiaBackend: this.theiaBackend,
      viewPool: this.viewPool,
      claudeTerminal,
      releaseTab: (tabId) => this.browserPreview.registry.remove(tabId),
      logger: this.logger
    });
    this.taskTabIpcController = taskTabs.ipc;
    this.workspaceIpcController = buildWorkspaces(workspaceRepo, idGenerator, taskTabs.projectTabs);

    const claudeAccounts = buildClaudeAccounts({
      claudeRepo,
      binaryResolver,
      idGenerator,
      logger: this.logger,
      vaultPath: paths.vaultPath,
      claudeProfilesRoot: paths.claudeProfilesRoot
    });
    this.claudeAccountIpcController = claudeAccounts.ipc;
    this.codeReviewIpcController = buildCodeReview(touchLog);
    this.changedFiles = buildChangedFilesFeed({ taskTabRepo, tabClaims, viewPool: this.viewPool });
    this.chatIpcController = new BentoChatIpcController(claudeAccounts.runtime, this.logger);
    this.agentsIpcController = buildAgents({ workspaceRepo, taskTabRepo, tmuxSocketPath });
  }

  public registerIpcHandlers(): void {
    this.workspaceIpcController.register();
    this.taskTabIpcController.register();
    this.claudeAccountIpcController.register();
    this.codeReviewIpcController.register();
    buildChangedFileBaseIpc(this.changedFiles, this.viewPool).register();
    this.chatIpcController.register();
    this.diagnosticsIpcController.register();
    this.agentsIpcController.register();
    this.resourcesIpcController.register();
    this.browserPreview.ipc.register();
    this.toolsSettingsIpc.register();
    this.commandMirrorIpc.register();
  }

  public attachWindow(window: BrowserWindow): void {
    this.viewPool.attachToWindow(window);
    this.claudeHibernation.start();
    this.changedFiles.start();
  }

  public shutdown(): void {
    this.claudeHibernation.stop();
    this.changedFiles.stop();
    this.viewPool.disposeAll();
    void this.ideMcp.stop();
    this.browserPreview.registry.killAllNow();
    this.theiaBackend.stop();
  }
}

/** Abaixo disto de memória disponível (MemAvailable no Linux), o Bento volta a manter só 3 views. */
const LOW_MEMORY_BYTES = 1.5 * 1024 ** 3;

function viewLimitByFreeMemory(): number {
  return os.freemem() < LOW_MEMORY_BYTES ? LOW_MEMORY_MAX_ACTIVE_VIEWS : DEFAULT_MAX_ACTIVE_VIEWS;
}
