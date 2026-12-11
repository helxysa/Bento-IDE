/** Fechar apagaria trabalho (alteração não commitada ou commit só na `bento/...`): pede confirmação. */
export const CONFIRM_CLOSE_CODES = new Set(['DIRTY_WORKTREE_ON_CLOSE', 'UNSHARED_COMMITS_ON_CLOSE']);

export function isTerminalToggleKey(event: KeyboardEvent): boolean {
  return event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'j';
}

/** Título digitado ao renomear: null = não muda (vazio ou igual ao atual). */
export function renamedTitle(draft: string, current: string): string | null {
  const title = draft.trim();
  return title.length === 0 || title === current ? null : title;
}
