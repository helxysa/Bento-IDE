import { useCallback, useEffect, useState } from 'react';

export interface BrowserActivityView {
  /** O Claude abriu ou navegou uma página nesta aba e ninguém olhou ainda. */
  readonly unseen: boolean;
  readonly clear: () => void;
}

function withFlag(current: ReadonlySet<string>, tabId: string, flag: boolean): ReadonlySet<string> {
  if (current.has(tabId) === flag) {
    return current;
  }
  const next = new Set(current);
  if (flag) {
    next.add(tabId);
  } else {
    next.delete(tabId);
  }
  return next;
}

/** Bolinha do globo: acende com atividade do navegador da aba, apaga ao abrir a aba Navegador. */
export function useBrowserActivity(tabId: string | null): BrowserActivityView {
  const [unseenTabs, setUnseenTabs] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(
    () =>
      window.bentoApi.browserActivity.onActivity((activity) =>
        setUnseenTabs((current) => withFlag(current, activity.tabId, activity.unseen))
      ),
    []
  );

  const clear = useCallback(() => {
    if (tabId) {
      setUnseenTabs((current) => withFlag(current, tabId, false));
    }
  }, [tabId]);

  return { unseen: tabId !== null && unseenTabs.has(tabId), clear };
}
