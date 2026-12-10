import { type ClaudeAccountProfile } from './ClaudeAccountProfile';
import { type SecretLookup } from './ClaudeEnvIsolationStrategy';

export interface ClaudeAccountRepository {
  findAll(): Promise<ReadonlyArray<ClaudeAccountProfile>>;
  findById(accountId: string): Promise<ClaudeAccountProfile | null>;
  save(profile: ClaudeAccountProfile): Promise<void>;
  delete(accountId: string): Promise<void>;
}

export interface SecretVaultGateway extends SecretLookup {
  storeSecret(accountId: string, secretValue: string): Promise<void>;
  deleteSecret(accountId: string): Promise<void>;
}

export interface WorkspaceAccountBindingRepository {
  getDefaultAccountId(workspaceId: string): Promise<string | null>;
  getAllBindings(): Promise<Readonly<Record<string, string>>>;
  setDefaultAccountId(workspaceId: string, accountId: string | null): Promise<void>;
  clearAccountBindings(accountId: string): Promise<void>;
}

export interface ClaudeLoginResult {
  readonly launched: boolean;
  readonly message: string;
}

export interface ClaudeLoginGateway {
  resolveAccountConfigDir(accountId: string): string;
  launchInteractiveLogin(configDir: string): Promise<ClaudeLoginResult>;
}
