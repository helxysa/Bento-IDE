import {
  type PaletteAction,
  type ScoredPaletteAction
} from './PaletteAction';

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function scoreSubsequence(query: string, candidate: string): number {
  let queryIndex = 0;
  let consecutive = 0;
  let bestBonus = 0;

  for (let i = 0; i < candidate.length && queryIndex < query.length; i += 1) {
    if (candidate[i] === query[queryIndex]) {
      queryIndex += 1;
      consecutive += 1;
      bestBonus = Math.max(bestBonus, consecutive);
    } else {
      consecutive = 0;
    }
  }

  if (queryIndex !== query.length) {
    return 0;
  }
  return 15 + bestBonus * 3;
}

function scoreField(token: string, rawField: string, weight: number): number {
  const field = normalizeText(rawField);
  if (field.length === 0) {
    return 0;
  }
  if (field === token) {
    return 100 * weight;
  }
  if (field.startsWith(token)) {
    return 80 * weight;
  }
  if (field.includes(token)) {
    return 60 * weight;
  }
  if (field.length >= 4 && token.startsWith(field)) {
    return 50 * weight;
  }
  const fuzzy = scoreSubsequence(token, field);
  return fuzzy > 0 ? fuzzy * weight : 0;
}

export class FuzzyActionMatcher {
  public match(
    actions: ReadonlyArray<PaletteAction>,
    rawQuery: string
  ): ReadonlyArray<ScoredPaletteAction> {
    const normalizedQuery = normalizeText(rawQuery);
    if (normalizedQuery.length === 0) {
      return actions.map((action, index) => ({
        action,
        score: Math.max(1, 100 - index)
      }));
    }

    const tokens = normalizedQuery.split(/\s+/).filter((token) => token.length > 0);
    const scored: ScoredPaletteAction[] = [];

    for (const action of actions) {
      const totalScore = this.scoreAction(action, tokens);
      if (totalScore > 0) {
        scored.push({ action, score: totalScore });
      }
    }

    return scored.sort((left, right) => right.score - left.score);
  }

  private scoreAction(action: PaletteAction, tokens: ReadonlyArray<string>): number {
    let total = 0;

    for (const token of tokens) {
      const tokenScore = this.scoreSingleToken(action, token);
      if (tokenScore === 0) {
        return 0;
      }
      total += tokenScore;
    }

    return total;
  }

  private scoreSingleToken(action: PaletteAction, token: string): number {
    const titleScore = scoreField(token, action.title, 1.4);
    const categoryScore = scoreField(token, action.category, 1.1);
    const subtitleScore = scoreField(token, action.subtitle, 0.9);
    const keywordScore = Math.max(
      0,
      ...action.keywords.map((keyword) => scoreField(token, keyword, 1.25))
    );
    return Math.max(titleScore, categoryScore, subtitleScore, keywordScore);
  }
}
