import fs from 'node:fs/promises';
import {
  ClaudeAccountProfile,
  type ClaudeAccountRepository,
  type ClaudeAccountSnapshot,
  type WorkspaceAccountBindingRepository
} from '@bento/core-domain';
import { type ActiveClaudeSessionSelection } from '../../../../shared/contracts/claude-accounts-ipc';
import {
  type ClaudeAccountsFile,
  claudeAccountsFileSchema
} from './ClaudeAccountRegistrySchema';
import { isFileNotFound } from '../../../shared/fsErrors';
import { writeJsonAtomically } from '../../../shared/jsonFile';


const EMPTY_FILE: ClaudeAccountsFile = {
  version: 1,
  accounts: [],
  workspaceDefaults: {},
  activeSession: null
};

export class JsonFileClaudeAccountRepository
  implements ClaudeAccountRepository, WorkspaceAccountBindingRepository
{
  public constructor(private readonly filePath: string) {}

  public async findAll(): Promise<ReadonlyArray<ClaudeAccountProfile>> {
    const data = await this.readFile();
    return data.accounts.map((snapshot) => this.rehydrateOrThrow(snapshot));
  }

  public async findById(accountId: string): Promise<ClaudeAccountProfile | null> {
    const accounts = await this.findAll();
    return accounts.find((account) => account.id === accountId) ?? null;
  }

  public async save(profile: ClaudeAccountProfile): Promise<void> {
    const data = await this.readFile();
    const updated = profile.toSnapshot();
    const exists = data.accounts.some((item) => item.id === profile.id);
    const nextAccounts = exists
      ? data.accounts.map((item) => (item.id === profile.id ? updated : item))
      : [...data.accounts, updated];

    await this.writeAtomically({ ...data, accounts: nextAccounts });
  }

  public async delete(accountId: string): Promise<void> {
    const data = await this.readFile();
    const nextAccounts = data.accounts.filter((item) => item.id !== accountId);
    await this.writeAtomically({ ...data, accounts: nextAccounts });
  }

  public async getDefaultAccountId(workspaceId: string): Promise<string | null> {
    const data = await this.readFile();
    return data.workspaceDefaults[workspaceId] ?? null;
  }

  public async getAllBindings(): Promise<Readonly<Record<string, string>>> {
    const data = await this.readFile();
    return { ...data.workspaceDefaults };
  }

  public async setDefaultAccountId(
    workspaceId: string,
    accountId: string | null
  ): Promise<void> {
    const data = await this.readFile();
    const nextDefaults = { ...data.workspaceDefaults };
    if (accountId === null) {
      delete nextDefaults[workspaceId];
    } else {
      nextDefaults[workspaceId] = accountId;
    }
    await this.writeAtomically({ ...data, workspaceDefaults: nextDefaults });
  }

  public async clearAccountBindings(accountId: string): Promise<void> {
    const data = await this.readFile();
    const nextDefaults: Record<string, string> = {};
    for (const [workspaceId, boundId] of Object.entries(data.workspaceDefaults)) {
      if (boundId !== accountId) {
        nextDefaults[workspaceId] = boundId;
      }
    }
    await this.writeAtomically({ ...data, workspaceDefaults: nextDefaults });
  }

  public async saveActiveSession(selection: ActiveClaudeSessionSelection): Promise<void> {
    const data = await this.readFile();
    await this.writeAtomically({ ...data, activeSession: selection });
  }

  /**
   * Conta do workspace (rótulo, tipo e pasta de config): a escolhida agora, se ele está na tela; senão a padrão dele
   * ou a primeira, como a tela faria ao abri-lo. Nunca devolve segredo.
   */
  public async getActiveAccountSummary(workspaceId: string): Promise<{
    readonly label: string;
    readonly authKind: 'oauth_cli' | 'api_token';
    readonly configDir: string | null;
  } | null> {
    const data = await this.readFile();
    const byId = (id: string | null | undefined) => data.accounts.find((item) => item.id === id);
    const account =
      data.activeSession?.workspaceId === workspaceId
        ? byId(data.activeSession.accountId)
        : (byId(data.workspaceDefaults[workspaceId]) ?? data.accounts[0]);
    return account
      ? { label: account.label, authKind: account.authKind, configDir: account.configDir }
      : null;
  }

  private async readFile(): Promise<ClaudeAccountsFile> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      return claudeAccountsFileSchema.parse(JSON.parse(raw));
    } catch (error: unknown) {
      if (isFileNotFound(error)) {
        return EMPTY_FILE;
      }
      throw new Error(
        `Falha ao ler claude-accounts.json em "${this.filePath}": ${
          error instanceof Error ? error.message : 'formato inválido'
        }`
      );
    }
  }

  private rehydrateOrThrow(snapshot: ClaudeAccountSnapshot): ClaudeAccountProfile {
    const result = ClaudeAccountProfile.rehydrate(snapshot);
    if (!result.ok) {
      throw result.error;
    }
    return result.value;
  }

  private writeAtomically(payload: ClaudeAccountsFile): Promise<void> {
    return writeJsonAtomically(this.filePath, payload);
  }
}
