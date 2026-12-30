import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createViewCover, type ViewCover } from '../../../shared/ui';

export const ViewSnapshotContext = createContext<string | null>(null);

/** Foto da view coberta, mostrada no lugar dela. */
export function useViewSnapshot(): string | null {
  return useContext(ViewSnapshotContext);
}

/** Cobertura da view da aba à vista; sair da tela da IDE libera tudo. */
export function useIdeViewCover(): { readonly cover: ViewCover; readonly snapshot: string | null } {
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const cover = useMemo(
    () =>
      createViewCover({
        capture: async () => {
          const response = await window.bentoApi.taskTabs.captureView();
          return response.ok ? response.data : null;
        },
        setCovered: (covered) => window.bentoApi.taskTabs.setViewCovered(covered),
        onSnapshot: setSnapshot
      }),
    []
  );
  useEffect(() => () => cover.dispose(), [cover]);
  return { cover, snapshot };
}
