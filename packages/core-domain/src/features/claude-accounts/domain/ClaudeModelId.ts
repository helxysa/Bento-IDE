export interface ClaudeModelOption {
  readonly id: string;
  readonly label: string;
  readonly tag?: string;
  /** Frase curta que diz para que o modelo serve. */
  readonly description?: string;
  /** Modelos em destaque aparecem direto no seletor; os outros ficam em "Mais modelos". */
  readonly featured?: boolean;
  /** Só roda com créditos de uso (fora do que o plano inclui). */
  readonly requiresCredits?: boolean;
}

export type ClaudeEffortLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export const CLAUDE_EFFORT_LEVELS: ReadonlyArray<ClaudeEffortLevel> = [
  'low',
  'medium',
  'high',
  'xhigh',
  'max'
];

export const DEFAULT_CLAUDE_EFFORT: ClaudeEffortLevel = 'medium';

export type ClaudeModelId = string;

export const CLAUDE_MODELS: ReadonlyArray<ClaudeModelOption> = [
  { id: 'fable', label: 'Fable 5.2', description: 'Para seus desafios mais difíceis', featured: true },
  {
    id: 'opus',
    label: 'Opus 5.5',
    description: 'Para trabalhos complexos e tarefas do dia a dia',
    featured: true
  },
  {
    id: 'sonnet',
    label: 'Sonnet 5.5',
    description: 'Mais eficiente para tarefas mais simples',
    featured: true
  },
  { id: 'haiku', label: 'Haiku 5.5', description: 'Mais rápido para respostas rápidas', featured: true }
];

/** O Fable vem incluído nos planos Max e Ultra; nos demais exige créditos de uso. */
export function fableRequiresCredits(subscriptionType: string | undefined): boolean {
  return !/max|ultra/i.test(subscriptionType ?? '');
}

export const DEFAULT_CLAUDE_MODEL_ID: ClaudeModelId = 'sonnet';

const RETIRED_MODEL_ALIASES: Readonly<Record<string, string>> = {
  'claude-sonnet-4-5': 'sonnet',
  'claude-opus-4-1': 'opus',
  'claude-haiku-4-5': 'haiku'
};

export function normalizeClaudeModelId(raw: string): ClaudeModelId {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return DEFAULT_CLAUDE_MODEL_ID;
  }
  return RETIRED_MODEL_ALIASES[trimmed] ?? trimmed;
}

export function isClaudeModelId(raw: string): raw is ClaudeModelId {
  return raw.trim().length > 0;
}
