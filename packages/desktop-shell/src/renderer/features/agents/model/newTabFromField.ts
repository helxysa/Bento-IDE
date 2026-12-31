import { namedTab, requestNewTab } from '../../../shared/ui';

/** O campo "Nome da aba" da lateral: null (Esc) não pede nada. Devolve se pediu. */
export function newTabFromField(projectId: string, typed: string | null): boolean {
  if (typed === null) {
    return false;
  }
  requestNewTab({ projectId, ...namedTab(typed) });
  return true;
}
