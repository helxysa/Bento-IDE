import { type ReactNode } from 'react';
import { ViewCoverContext } from '../../../shared/ui';
import { useIdeViewCover, ViewSnapshotContext } from '../hooks/useIdeViewCover';

/** Envolve a tela da IDE: os menus e modais dela seguram a view do Theia por aqui. */
export function IdeViewCover({ children }: { readonly children: ReactNode }) {
  const { cover, snapshot } = useIdeViewCover();
  return (
    <ViewCoverContext.Provider value={cover}>
      <ViewSnapshotContext.Provider value={snapshot}>{children}</ViewSnapshotContext.Provider>
    </ViewCoverContext.Provider>
  );
}
