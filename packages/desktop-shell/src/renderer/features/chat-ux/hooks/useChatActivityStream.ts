import { useEffect } from 'react';
import { mergeActivity, parseActivityRequestId } from './chatActivity';
import { updateChatSession } from './chatSessionStore';

/** Recebe do processo principal o que o Claude está fazendo e anota no turno certo (da aba certa). */
export function useChatActivityStream(): void {
  useEffect(
    () =>
      window.bentoApi.chat.onActivity((event) => {
        const target = parseActivityRequestId(event.requestId);
        if (!target) {
          return;
        }
        updateChatSession(target.sessionKey, (session) => ({
          ...session,
          turns: session.turns.map((turn) =>
            turn.id === target.turnId
              ? { ...turn, activity: mergeActivity(turn.activity ?? [], event.activity) }
              : turn
          )
        }));
      }),
    []
  );
}
