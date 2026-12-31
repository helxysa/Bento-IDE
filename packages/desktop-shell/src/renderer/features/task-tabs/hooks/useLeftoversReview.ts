import { useCallback, useRef, useState } from 'react';
import { type LeftoverChoice, type TabLeftoversDto, type TaskTabDto } from '@bento/core-domain';
import { choiceOf, needsReview } from '../model/leftovers';

export interface LeftoversReview {
  readonly tab: TaskTabDto;
  readonly list: TabLeftoversDto;
}

export interface LeftoversReviewState {
  readonly requestCloseTab: (tab: TaskTabDto) => Promise<void>;
  /** Aba esperando a pessoa decidir o que desligar. */
  readonly leftoversReview: LeftoversReview | null;
  readonly confirmLeftovers: (checked: ReadonlyArray<number>) => Promise<void>;
  readonly cancelLeftovers: () => void;
}

export interface LeftoversReviewDeps {
  readonly close: (tab: TaskTabDto, choice?: LeftoverChoice) => Promise<void>;
  readonly markClosing: (tabId: string, closing: boolean) => void;
}

const UNCHECKED: TabLeftoversDto = { ok: false, ticket: '', items: [] };

/** Antes de fechar, pergunta o que desligar quando a aba deixou servidor solto. */
export function useLeftoversReview({ close, markClosing }: LeftoversReviewDeps): LeftoversReviewState {
  // Fila: fechar outra aba enquanto um aviso está aberto não pode sumir com o primeiro.
  const [reviews, setReviews] = useState<ReadonlyArray<LeftoversReview>>([]);
  const leftoversReview = reviews[0] ?? null;
  const inFlight = useRef(new Set<string>());

  const finish = useCallback(
    async (tab: TaskTabDto, choice?: LeftoverChoice) => {
      await close(tab, choice);
      inFlight.current.delete(tab.id);
    },
    [close]
  );

  const requestCloseTab = useCallback(
    async (tab: TaskTabDto) => {
      // Segundo clique (ou o atalho) com a aba já fechando é ignorado.
      if (inFlight.current.has(tab.id)) {
        return;
      }
      inFlight.current.add(tab.id);
      markClosing(tab.id, true);
      const response = await window.bentoApi.taskTabs.listLeftovers(tab.id);
      const list = response.ok ? response.data : UNCHECKED;
      if (needsReview(list)) {
        setReviews((queue) => [...queue, { tab, list }]);
        return;
      }
      await finish(tab);
    },
    [finish, markClosing]
  );

  const confirmLeftovers = useCallback(
    async (checked: ReadonlyArray<number>) => {
      if (leftoversReview) {
        setReviews((queue) => queue.slice(1));
        await finish(leftoversReview.tab, choiceOf(leftoversReview.list, checked));
      }
    },
    [leftoversReview, finish]
  );

  const cancelLeftovers = useCallback(() => {
    if (leftoversReview) {
      inFlight.current.delete(leftoversReview.tab.id);
      markClosing(leftoversReview.tab.id, false);
      setReviews((queue) => queue.slice(1));
    }
  }, [leftoversReview, markClosing]);

  return { requestCloseTab, leftoversReview, confirmLeftovers, cancelLeftovers };
}
