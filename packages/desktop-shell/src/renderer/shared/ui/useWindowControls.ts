import { useCallback } from 'react';

export interface WindowControlsActions {
  readonly minimize: () => void;
  readonly toggleMaximize: () => void;
  readonly close: () => void;
}

export function useWindowControls(): WindowControlsActions {
  const minimize = useCallback(() => {
    void window.bentoApi.windowControls.minimize();
  }, []);

  const toggleMaximize = useCallback(() => {
    void window.bentoApi.windowControls.toggleMaximize();
  }, []);

  const close = useCallback(() => {
    void window.bentoApi.windowControls.close();
  }, []);

  return { minimize, toggleMaximize, close };
}
