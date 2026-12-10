import { type FormEvent, useState } from 'react';
import {
  CLAUDE_MODELS,
  type ClaudeAccountDto,
  type ClaudeAuthKind,
  type ClaudeModelId,
  DEFAULT_CLAUDE_MODEL_ID
} from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { PillButton, TextInput } from '../../../shared/ui';

export interface AddClaudeAccountFormProps {
  readonly onRegisterOAuth: (
    label: string,
    defaultModel: ClaudeModelId
  ) => Promise<IpcResponse<ClaudeAccountDto>>;
  readonly onRegisterToken: (
    label: string,
    apiToken: string,
    defaultModel: ClaudeModelId
  ) => Promise<IpcResponse<ClaudeAccountDto>>;
}

export function AddClaudeAccountForm({
  onRegisterOAuth,
  onRegisterToken
}: AddClaudeAccountFormProps) {
  const [authKind, setAuthKind] = useState<ClaudeAuthKind>('oauth_cli');
  const [label, setLabel] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [defaultModel, setDefaultModel] = useState<ClaudeModelId>(DEFAULT_CLAUDE_MODEL_ID);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);

    const response =
      authKind === 'oauth_cli'
        ? await onRegisterOAuth(label, defaultModel)
        : await onRegisterToken(label, apiToken, defaultModel);

    setSubmitting(false);
    if (!response.ok) {
      setFormError(response.error.message);
      return;
    }

    setLabel('');
    setApiToken('');
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4"
    >
      <div className="flex flex-wrap gap-1.5">
        <PillButton
          variant={authKind === 'oauth_cli' ? 'primary' : 'secondary'}
          onClick={() => setAuthKind('oauth_cli')}
          data-testid="auth-kind-oauth"
          className="px-3 py-1 text-[11px]"
        >
          Conta OAuth (CLAUDE_CONFIG_DIR)
        </PillButton>
        <PillButton
          variant={authKind === 'api_token' ? 'primary' : 'secondary'}
          onClick={() => setAuthKind('api_token')}
          data-testid="auth-kind-token"
          className="px-3 py-1 text-[11px]"
        >
          API Token (Keyring)
        </PillButton>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput
          id="claude-account-label"
          label="Nome do perfil"
          placeholder={authKind === 'oauth_cli' ? 'Ex.: Claude Empresa' : 'Ex.: Token Pessoal'}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          data-testid="claude-account-label-input"
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="claude-default-model" className="text-xs font-medium text-zinc-400">
            Modelo padrão
          </label>
          <select
            id="claude-default-model"
            value={defaultModel}
            onChange={(event) => setDefaultModel(event.target.value as ClaudeModelId)}
            className="rounded-xl border border-white/[0.1] bg-[#16181d] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-sky-400/60"
          >
            {CLAUDE_MODELS.map((model) => (
              <option key={model.id} value={model.id} className="bg-[#1e2026] text-zinc-100">
                {model.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {authKind === 'api_token' ? (
        <TextInput
          id="claude-api-token"
          label="Anthropic API Token"
          type="password"
          placeholder="sk-ant-..."
          value={apiToken}
          onChange={(event) => setApiToken(event.target.value)}
          data-testid="claude-api-token-input"
        />
      ) : null}

      {formError ? (
        <p role="alert" data-testid="claude-account-form-error" className="text-xs font-medium text-rose-400">
          {formError}
        </p>
      ) : null}

      <div className="flex justify-end">
        <PillButton type="submit" disabled={submitting} data-testid="add-claude-account-submit">
          {submitting ? 'Salvando...' : 'Adicionar conta'}
        </PillButton>
      </div>
    </form>
  );
}
