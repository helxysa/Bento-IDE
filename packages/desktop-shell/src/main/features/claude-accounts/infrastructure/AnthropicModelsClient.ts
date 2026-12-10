import {
  CLAUDE_MODELS,
  type ClaudeModelOption,
  type ResolvedExecutionCredentials
} from '@bento/core-domain';

interface AnthropicModelsPayload {
  readonly data?: ReadonlyArray<{
    readonly id?: string;
    readonly display_name?: string;
  }>;
}

/**
 * Só conta com chave de API consulta a API diretamente: a chave é do próprio usuário.
 * Contas por assinatura (login pelo Claude Code) nunca têm o token lido nem usado pelo Bento:
 * o login e as requisições ficam inteiramente com o CLI do Claude Code.
 */
function buildAuthHeaders(credentials: ResolvedExecutionCredentials): Record<string, string> | null {
  if (credentials.account.authKind !== 'api_token') {
    return null;
  }
  const apiKey = credentials.executionEnv.env['ANTHROPIC_API_KEY'];
  if (!apiKey) {
    return null;
  }
  return {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01'
  };
}

function mergeModelsWithDefaults(
  payload: AnthropicModelsPayload
): ReadonlyArray<ClaudeModelOption> {
  const seen = new Set(CLAUDE_MODELS.map((m) => m.id));
  const merged: ClaudeModelOption[] = [...CLAUDE_MODELS];
  for (const item of payload.data ?? []) {
    if (typeof item.id !== 'string' || item.id.length === 0 || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    merged.push({
      id: item.id,
      label: item.display_name?.trim() || item.id
    });
  }
  return merged;
}

async function requestModels(
  headers: Record<string, string> | null
): Promise<ReadonlyArray<ClaudeModelOption>> {
  if (!headers) {
    return CLAUDE_MODELS;
  }
  try {
    const response = await fetch('https://api.anthropic.com/v1/models?limit=50', {
      method: 'GET',
      headers
    });
    if (!response.ok) {
      return CLAUDE_MODELS;
    }
    return mergeModelsWithDefaults((await response.json()) as AnthropicModelsPayload);
  } catch {
    return CLAUDE_MODELS;
  }
}

export async function fetchAnthropicModels(
  credentials: ResolvedExecutionCredentials
): Promise<ReadonlyArray<ClaudeModelOption>> {
  return requestModels(buildAuthHeaders(credentials));
}

export async function formatAccountUsageSummary(
  credentials: ResolvedExecutionCredentials,
  workingDirectory: string
): Promise<string> {
  const { account, model } = credentials;
  if (account.authKind === 'oauth_cli') {
    return [
      `Conta ativa: ${account.label} (login pelo Claude Code)`,
      `Modelo ativo: ${model}`,
      `Diretório da aba: ${workingDirectory}`,
      'Plano e limites de uso: veja com /usage no próprio Claude Code (o Bento não lê as credenciais da assinatura).'
    ].join('\n');
  }

  return [
    `Conta ativa: ${account.label} (API Token - Anthropic Console)`,
    `Modelo ativo: ${model}`,
    `Diretório da aba: ${workingDirectory}`,
    'Consumo e créditos gerenciados em console.anthropic.com/settings/usage.'
  ].join('\n');
}
