import { type ClaudeSessionSnapshot } from './ClaudeReopenPolicy';
import { type ClaudeToolsInventory } from './ClaudeTools';

/** Onde o Claude vai rodar: pasta da aba e pasta de config da conta (null = a `~/.claude` da pessoa). */
export interface ClaudeToolsTarget {
  readonly workspaceDirectory: string;
  readonly configDir: string | null;
}

export interface ClaudeToolsInventoryReader {
  /** Raiz do projeto (a mesma para abas, worktrees e contas). */
  projectOf(workspaceDirectory: string): Promise<string>;
  read(target: ClaudeToolsTarget): Promise<ClaudeToolsInventory>;
}

export interface AccountToolsProjection {
  /** Leva o inventário para a pasta da conta; devolve o que não deu para aplicar. */
  apply(configDir: string, inventory: ClaudeToolsInventory): Promise<ReadonlyArray<string>>;
}

export interface ClaudeToolChoicesRepository {
  /** Itens desligados no projeto (`tipo:nome`). */
  readOff(projectRoot: string): Promise<ReadonlySet<string>>;
  setEnabled(projectRoot: string, key: string, enabled: boolean): Promise<void>;
}

export interface ClaudeToolsStampRepository {
  /** O Claude aberto na aba nasceu com estas extensões? Sem marca, só quando não há o que levar. */
  isCurrent(tabId: string, fingerprint: string): Promise<boolean>;
  write(tabId: string, fingerprint: string): Promise<void>;
  /** Grava o `--mcp-config` extra da aba (0600); null quando não há servidor. */
  writeMcpConfig(tabId: string, servers: Readonly<Record<string, unknown>>): Promise<string | null>;
}

export interface OpenClaudeSession extends ClaudeSessionSnapshot {
  /** Há um Playwright que não é o nosso embaixo do Claude. */
  readonly projectBrowser?: boolean;
  /** O Claude foi aberto já com a negação do Playwright no `--settings`. */
  readonly denialPassed?: boolean;
  readonly configDir: string | null;
}

export interface ClaudeSessionReader {
  /** null quando a aba não tem Claude rodando. */
  read(tmuxSessionName: string): Promise<OpenClaudeSession | null>;
  /** Há comando do Claude ainda rodando (inclusive em segundo plano)? Olha todos os processos: só na hora de reabrir. */
  isRunningCommand(tmuxSessionName: string): Promise<boolean>;
}
