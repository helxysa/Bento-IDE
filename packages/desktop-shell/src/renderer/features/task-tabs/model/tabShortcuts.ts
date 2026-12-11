import { type TaskTabDto } from '@bento/core-domain';

/** Fechar apagaria trabalho (alteração não commitada ou commit só na `bento/...`): pede confirmação. */
export const CONFIRM_CLOSE_CODES = new Set(['DIRTY_WORKTREE_ON_CLOSE', 'UNSHARED_COMMITS_ON_CLOSE']);

export function findTabByDigitKey(key: string, tabs: ReadonlyArray<TaskTabDto>): TaskTabDto | undefined {
  const digit = Number.parseInt(key, 10);
  if (Number.isNaN(digit) || digit < 1 || digit > 9) {
    return undefined;
  }
  return tabs[digit - 1];
}

export function isTerminalToggleKey(event: KeyboardEvent): boolean {
  return event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'j';
}

/** Título digitado ao renomear: null = não muda (vazio ou igual ao atual). */
export function renamedTitle(draft: string, current: string): string | null {
  const title = draft.trim();
  return title.length === 0 || title === current ? null : title;
}
