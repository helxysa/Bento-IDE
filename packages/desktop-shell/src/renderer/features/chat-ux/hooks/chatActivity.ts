import { type ChatActivity } from '../../../../shared/contracts/chat-ipc';

const MAX_ACTIVITY_ITEMS = 60;

/** Atualiza a ação com o mesmo id (running -> done/error) ou acrescenta uma nova; limita o tamanho. */
export function mergeActivity(
  current: ReadonlyArray<ChatActivity>,
  incoming: ChatActivity
): ReadonlyArray<ChatActivity> {
  const exists = current.some((item) => item.id === incoming.id);
  const next = exists
    ? current.map((item) => (item.id === incoming.id ? incoming : item))
    : [...current, incoming];
  return next.length > MAX_ACTIVITY_ITEMS ? next.slice(next.length - MAX_ACTIVITY_ITEMS) : next;
}

const REQUEST_SEPARATOR = '|';

export function buildActivityRequestId(sessionKey: string, turnId: string): string {
  return `${sessionKey}${REQUEST_SEPARATOR}${turnId}`;
}

export function parseActivityRequestId(requestId: string): { sessionKey: string; turnId: string } | null {
  const index = requestId.lastIndexOf(REQUEST_SEPARATOR);
  return index > 0
    ? { sessionKey: requestId.slice(0, index), turnId: requestId.slice(index + 1) }
    : null;
}

const PAST_TENSE: Readonly<Record<string, string>> = {
  Lendo: 'Leu',
  Editando: 'Editou',
  Criando: 'Criou',
  Executando: 'Executou',
  Buscando: 'Buscou',
  Listando: 'Listou',
  Acessando: 'Acessou',
  Pesquisando: 'Pesquisou',
  Planejando: 'Planejou'
};

/** Ação concluída lê melhor no passado ("Executou"), não "Executando". */
export function pastTenseLabel(label: string): string {
  return PAST_TENSE[label] ?? label;
}

/** Ordem de leitura: cada agente seguido das ações dele; o resto na ordem em que aconteceu. */
export function orderActivity(items: ReadonlyArray<ChatActivity>): ReadonlyArray<ChatActivity> {
  const ids = new Set(items.map((item) => item.id));
  const childrenOf = (parentId: string) => items.filter((item) => item.parentId === parentId);
  return items
    .filter((item) => item.parentId === null || !ids.has(item.parentId))
    .flatMap((root) => [root, ...childrenOf(root.id)]);
}
