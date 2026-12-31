import { useState } from 'react';
import { type SidebarTabActions } from '../components/SidebarTabRow';

/** Campo de aba nova aberto, e a consulta refeita depois de renomear ou marcar aba de outro projeto. */
export function useSidebarTabs(actions: SidebarTabActions) {
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refreshed = () => setRevision((count) => count + 1);
  return {
    addingIn,
    setAddingIn,
    revision,
    actions: {
      rename: (tabId: string, title: string) => actions.rename(tabId, title).then(refreshed),
      setTag: (tab: { readonly id: string; readonly title: string }, tag: string | null) => actions.setTag(tab, tag).then(refreshed)
    }
  };
}
