import { useEffect, useRef } from 'react';
import { dropChatSession } from './chatSessionStore';

/** Aba fechada = conversa descartada. Trocar de aba NÃO descarta: o chat de cada aba é mantido. */
export function useDropClosedTabChats(tabIds: ReadonlyArray<string>): void {
  const knownRef = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const current = new Set(tabIds);
    knownRef.current.forEach((id) => {
      if (!current.has(id)) {
        dropChatSession(id);
      }
    });
    knownRef.current = current;
  }, [tabIds]);
}
