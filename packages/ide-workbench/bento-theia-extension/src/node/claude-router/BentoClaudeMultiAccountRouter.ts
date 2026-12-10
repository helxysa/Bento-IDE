import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface PersistedClaudeAccount {
  readonly id: string;
  readonly label: string;
  readonly authKind: 'oauth_cli' | 'api_token';
  readonly configDir: string | null;
  readonly defaultModel: string;
}

interface PersistedClaudeAccountsFile {
  readonly accounts: ReadonlyArray<PersistedClaudeAccount>;
  readonly activeSession?: {
    readonly workspaceId: string;
    readonly accountId: string | null;
    readonly model: string;
  } | null;
}

export interface RoutedClaudeEnv {
  readonly accountLabel: string | null;
  readonly model: string | null;
  readonly envOverrides: Readonly<Record<string, string>>;
  readonly removedEnvKeys: ReadonlyArray<string>;
}

export class BentoClaudeMultiAccountRouter {
  public constructor(
    private readonly accountsFilePath: string = BentoClaudeMultiAccountRouter.defaultPath()
  ) {}

  public static defaultPath(): string {
    const override = process.env['BENTO_CLAUDE_ACCOUNTS_PATH']?.trim();
    if (override && override.length > 0) {
      return override;
    }
    const xdgConfig = process.env['XDG_CONFIG_HOME']?.trim();
    const base =
      xdgConfig && xdgConfig.length > 0 ? xdgConfig : path.join(os.homedir(), '.config');
    return path.join(base, 'bento', 'claude-accounts.json');
  }

  public resolveActiveRouting(): RoutedClaudeEnv {
    const file = this.readAccountsFile();
    const activeAccountId = file?.activeSession?.accountId ?? null;
    if (!file || !activeAccountId) {
      return { accountLabel: null, model: null, envOverrides: {}, removedEnvKeys: [] };
    }

    const account = file.accounts.find((item) => item.id === activeAccountId);
    if (!account) {
      return { accountLabel: null, model: null, envOverrides: {}, removedEnvKeys: [] };
    }

    const model = file.activeSession?.model ?? account.defaultModel;
    return this.buildRoutingForAccount(account, model);
  }

  private buildRoutingForAccount(
    account: PersistedClaudeAccount,
    model: string
  ): RoutedClaudeEnv {
    if (account.authKind === 'oauth_cli' && account.configDir) {
      return {
        accountLabel: account.label,
        model,
        envOverrides: {
          CLAUDE_CONFIG_DIR: account.configDir,
          BENTO_CLAUDE_MODEL: model
        },
        removedEnvKeys: ['ANTHROPIC_API_KEY']
      };
    }

    return {
      accountLabel: account.label,
      model,
      envOverrides: { BENTO_CLAUDE_MODEL: model },
      removedEnvKeys: ['CLAUDE_CONFIG_DIR']
    };
  }

  private readAccountsFile(): PersistedClaudeAccountsFile | null {
    if (!fs.existsSync(this.accountsFilePath)) {
      return null;
    }
    try {
      const raw = fs.readFileSync(this.accountsFilePath, 'utf-8');
      return JSON.parse(raw) as PersistedClaudeAccountsFile;
    } catch {
      return null;
    }
  }
}
