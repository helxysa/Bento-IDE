import { describe, expect, it } from 'vitest';
import { type IdGenerator } from '../../../shared';
import {
  DuplicateClaudeAccountLabelError,
  InvalidApiTokenError
} from '../domain/ClaudeAccountErrors';
import {
  type ClaudeAccountRepository,
  type ClaudeLoginGateway,
  type SecretVaultGateway,
  type WorkspaceAccountBindingRepository
} from '../domain/ClaudeAccountPorts';
import { type ClaudeAccountProfile } from '../domain/ClaudeAccountProfile';
import { ClaudeEnvStrategyRegistry } from '../domain/ClaudeEnvIsolationStrategy';
import { ListClaudeAccountsUseCase } from './ListClaudeAccountsUseCase';
import { RegisterOAuthClaudeAccountUseCase } from './RegisterOAuthClaudeAccountUseCase';
import { RegisterTokenClaudeAccountUseCase } from './RegisterTokenClaudeAccountUseCase';
import { RemoveClaudeAccountUseCase } from './RemoveClaudeAccountUseCase';
import { ResolveExecutionCredentialsUseCase } from './ResolveExecutionCredentialsUseCase';
import { SetWorkspaceDefaultAccountUseCase } from './SetWorkspaceDefaultAccountUseCase';

class MemoryAccountRepo implements ClaudeAccountRepository {
  private readonly store = new Map<string, ClaudeAccountProfile>();
  public async findAll(): Promise<ReadonlyArray<ClaudeAccountProfile>> {
    return Array.from(this.store.values());
  }
  public async findById(id: string): Promise<ClaudeAccountProfile | null> {
    return this.store.get(id) ?? null;
  }
  public async save(profile: ClaudeAccountProfile): Promise<void> {
    this.store.set(profile.id, profile);
  }
  public async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
}

class MemoryVault implements SecretVaultGateway {
  public readonly secrets = new Map<string, string>();
  public async storeSecret(id: string, value: string): Promise<void> {
    this.secrets.set(id, value);
  }
  public async readSecret(id: string): Promise<string | null> {
    return this.secrets.get(id) ?? null;
  }
  public async deleteSecret(id: string): Promise<void> {
    this.secrets.delete(id);
  }
}

class MemoryBindings implements WorkspaceAccountBindingRepository {
  private readonly bindings = new Map<string, string>();
  public async getDefaultAccountId(wsId: string): Promise<string | null> {
    return this.bindings.get(wsId) ?? null;
  }
  public async getAllBindings(): Promise<Readonly<Record<string, string>>> {
    return Object.fromEntries(this.bindings.entries());
  }
  public async setDefaultAccountId(wsId: string, accountId: string | null): Promise<void> {
    if (accountId === null) {
      this.bindings.delete(wsId);
      return;
    }
    this.bindings.set(wsId, accountId);
  }
  public async clearAccountBindings(accountId: string): Promise<void> {
    for (const [wsId, boundId] of this.bindings.entries()) {
      if (boundId === accountId) {
        this.bindings.delete(wsId);
      }
    }
  }
}

function createHarness() {
  const repo = new MemoryAccountRepo();
  const vault = new MemoryVault();
  const bindings = new MemoryBindings();
  const strategies = ClaudeEnvStrategyRegistry.createDefault();
  let seq = 0;
  const ids: IdGenerator = { next: () => `acc-${++seq}` };
  const loginGateway: ClaudeLoginGateway = {
    resolveAccountConfigDir: (id) => `/home/user/.config/bento/claude-accounts/${id}`,
    launchInteractiveLogin: async () => ({ launched: true, message: 'ok' })
  };

  return {
    vault,
    registerOAuth: new RegisterOAuthClaudeAccountUseCase(repo, loginGateway, ids),
    registerToken: new RegisterTokenClaudeAccountUseCase(repo, vault, ids),
    list: new ListClaudeAccountsUseCase(repo, bindings),
    setDefault: new SetWorkspaceDefaultAccountUseCase(repo, bindings),
    resolve: new ResolveExecutionCredentialsUseCase(repo, vault, strategies),
    remove: new RemoveClaudeAccountUseCase(repo, vault, bindings)
  };
}

describe('Claude Accounts Use Cases', () => {
  it('cadastra múltiplas contas OAuth e API Token, valida duplicidade/token e vincula padrão', async () => {
    const h = createHarness();

    const corp = await h.registerOAuth.execute({ label: 'Claude Empresa' });
    const personal = await h.registerOAuth.execute({ label: 'Claude Pessoal' });
    expect(corp.ok && personal.ok).toBe(true);
    if (!corp.ok || !personal.ok) {
      return;
    }

    const dup = await h.registerOAuth.execute({ label: 'claude empresa' });
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.error).toBeInstanceOf(DuplicateClaudeAccountLabelError);
    }

    const badToken = await h.registerToken.execute({
      label: 'Token Inválido',
      apiToken: 'abc-123'
    });
    expect(badToken.ok).toBe(false);
    if (!badToken.ok) {
      expect(badToken.error).toBeInstanceOf(InvalidApiTokenError);
    }

    const tokenAcc = await h.registerToken.execute({
      label: 'Token Pessoal',
      apiToken: 'sk-ant-api03-secret-token-value'
    });
    expect(tokenAcc.ok).toBe(true);
    if (!tokenAcc.ok) {
      return;
    }

    await h.setDefault.execute({ workspaceId: 'ws-falcon', accountId: corp.value.id });
    const overview = await h.list.execute();
    expect(overview.accounts).toHaveLength(3);
    expect(overview.workspaceDefaults['ws-falcon']).toBe(corp.value.id);

    const resolvedToken = await h.resolve.execute({
      accountId: tokenAcc.value.id,
      modelOverride: 'claude-opus-4-1',
      baseEnv: { CLAUDE_CONFIG_DIR: '/old/dir', PATH: '/usr/bin' }
    });
    expect(resolvedToken.ok).toBe(true);
    if (resolvedToken.ok) {
      expect(resolvedToken.value.model).toBe('claude-opus-4-1');
      expect(resolvedToken.value.executionEnv.env['ANTHROPIC_API_KEY']).toBe(
        'sk-ant-api03-secret-token-value'
      );
      expect(resolvedToken.value.executionEnv.env['CLAUDE_CONFIG_DIR']).toBeUndefined();
    }

    await h.remove.execute({ accountId: corp.value.id });
    const afterRemove = await h.list.execute();
    expect(afterRemove.workspaceDefaults['ws-falcon']).toBeUndefined();
  });
});
