import { useCallback, useEffect, useState } from 'react';
import {
  CLAUDE_MODELS,
  type ClaudeAccountDto,
  type ClaudeModelId,
  type ClaudeModelOption,
  DEFAULT_CLAUDE_MODEL_ID,
  normalizeClaudeModelId
} from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';

export interface ClaudeAccountsControllerState {
  readonly accounts: ReadonlyArray<ClaudeAccountDto>;
  readonly connectedAccountIds: ReadonlyArray<string>;
  readonly workspaceDefaults: Readonly<Record<string, string>>;
  readonly activeAccountId: string | null;
  readonly activeModel: ClaudeModelId;
  readonly availableModels: ReadonlyArray<ClaudeModelOption>;
  readonly loading: boolean;
  readonly error: string | null;
  readonly notice: string | null;
  readonly clearMessages: () => void;
  readonly registerOAuth: (
    label: string,
    defaultModel?: ClaudeModelId
  ) => Promise<IpcResponse<ClaudeAccountDto>>;
  readonly registerToken: (
    label: string,
    apiToken: string,
    defaultModel?: ClaudeModelId
  ) => Promise<IpcResponse<ClaudeAccountDto>>;
  readonly setWorkspaceDefault: (workspaceId: string, accountId: string | null) => Promise<void>;
  readonly selectActiveAccount: (accountId: string | null) => Promise<void>;
  readonly selectActiveModel: (model: ClaudeModelId) => Promise<void>;
  readonly launchLogin: (accountId: string) => Promise<void>;
  readonly removeAccount: (accountId: string) => Promise<void>;
}

export function useClaudeAccountsController(
  workspaceId?: string
): ClaudeAccountsControllerState {
  const [accounts, setAccounts] = useState<ReadonlyArray<ClaudeAccountDto>>([]);
  const [connectedAccountIds, setConnectedAccountIds] = useState<ReadonlyArray<string>>([]);
  const [workspaceDefaults, setWorkspaceDefaults] = useState<Readonly<Record<string, string>>>({});
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [activeModel, setActiveModel] = useState<ClaudeModelId>(DEFAULT_CLAUDE_MODEL_ID);
  const [availableModels, setAvailableModels] =
    useState<ReadonlyArray<ClaudeModelOption>>(CLAUDE_MODELS);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const syncActiveToMain = useCallback(
    async (accountId: string | null, model: ClaudeModelId) => {
      if (!workspaceId) {
        return;
      }
      await window.bentoApi.claudeAccounts.setActiveSession({
        workspaceId,
        accountId,
        model
      });
    },
    [workspaceId]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    const response = await window.bentoApi.claudeAccounts.list();
    if (!response.ok) {
      setError(response.error.message);
      setLoading(false);
      return;
    }

    const nextAccounts = response.data.accounts;
    const nextDefaults = response.data.workspaceDefaults;
    setAccounts(nextAccounts);
    setConnectedAccountIds(response.data.connectedAccountIds);
    setWorkspaceDefaults(nextDefaults);

    const boundDefaultId = workspaceId ? nextDefaults[workspaceId] ?? null : null;
    const preferredAccount =
      nextAccounts.find((acc) => acc.id === boundDefaultId) ?? nextAccounts[0] ?? null;

    const resolvedId = preferredAccount?.id ?? null;
    const resolvedModel = normalizeClaudeModelId(
      preferredAccount?.defaultModel ?? DEFAULT_CLAUDE_MODEL_ID
    );
    setActiveAccountId(resolvedId);
    setActiveModel(resolvedModel);
    await syncActiveToMain(resolvedId, resolvedModel);
    setLoading(false);
  }, [workspaceId, syncActiveToMain]);

  useEffect(() => {
    let cancelled = false;
    void window.bentoApi.claudeAccounts.listModels(activeAccountId).then((response) => {
      if (!cancelled && response.ok && response.data.length > 0) {
        setAvailableModels(response.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeAccountId]);

  useEffect(() => {
    void refresh();
    const handleFocus = () => {
      void refresh();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [refresh]);

  const registerOAuth = useCallback(
    async (label: string, defaultModel?: ClaudeModelId) => {
      setError(null);
      setNotice(null);
      const response = await window.bentoApi.claudeAccounts.registerOAuth(label, defaultModel);
      if (response.ok) {
        await refresh();
      }
      return response;
    },
    [refresh]
  );

  const registerToken = useCallback(
    async (label: string, apiToken: string, defaultModel?: ClaudeModelId) => {
      setError(null);
      setNotice(null);
      const response = await window.bentoApi.claudeAccounts.registerToken(
        label,
        apiToken,
        defaultModel
      );
      if (response.ok) {
        await refresh();
      }
      return response;
    },
    [refresh]
  );

  const setWorkspaceDefault = useCallback(
    async (targetWorkspaceId: string, accountId: string | null) => {
      setError(null);
      const response = await window.bentoApi.claudeAccounts.setWorkspaceDefault(
        targetWorkspaceId,
        accountId
      );
      if (!response.ok) {
        setError(response.error.message);
        return;
      }
      await refresh();
    },
    [refresh]
  );

  const selectActiveAccount = useCallback(
    async (accountId: string | null) => {
      setActiveAccountId(accountId);
      const matched = accounts.find((acc) => acc.id === accountId);
      const nextModel = matched?.defaultModel ?? activeModel;
      setActiveModel(nextModel);
      await syncActiveToMain(accountId, nextModel);
    },
    [accounts, activeModel, syncActiveToMain]
  );

  const selectActiveModel = useCallback(
    async (model: ClaudeModelId) => {
      setActiveModel(model);
      await syncActiveToMain(activeAccountId, model);
    },
    [activeAccountId, syncActiveToMain]
  );

  const launchLogin = useCallback(async (accountId: string) => {
    setError(null);
    setNotice(null);
    const response = await window.bentoApi.claudeAccounts.launchLogin(accountId);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setNotice(response.data.message);
  }, []);

  const removeAccount = useCallback(
    async (accountId: string) => {
      setError(null);
      const response = await window.bentoApi.claudeAccounts.remove(accountId);
      if (!response.ok) {
        setError(response.error.message);
        return;
      }
      await refresh();
    },
    [refresh]
  );

  const clearMessages = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  return {
    accounts,
    connectedAccountIds,
    workspaceDefaults,
    activeAccountId,
    activeModel,
    availableModels,
    loading,
    error,
    notice,
    clearMessages,
    registerOAuth,
    registerToken,
    setWorkspaceDefault,
    selectActiveAccount,
    selectActiveModel,
    launchLogin,
    removeAccount
  };
}
