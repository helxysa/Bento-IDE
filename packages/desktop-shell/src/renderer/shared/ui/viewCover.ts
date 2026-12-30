import { createContext, useContext, useEffect } from 'react';

/** Espera antes de mostrar a view: um menu que fecha e abre um modal não a faz piscar por cima. */
const RELEASE_DELAY_MS = 120;

export interface ViewCoverDeps {
  readonly capture: () => Promise<string | null>;
  readonly setCovered: (covered: boolean) => Promise<unknown>;
  /** Foto da view, mostrada no lugar dela enquanto está coberta. */
  readonly onSnapshot: (snapshot: string | null) => void;
}

export interface ViewCover {
  /** Cobre a view do IDE até a função devolvida ser chamada. */
  hold(): () => void;
  dispose(): void;
}

/**
 * A view do Theia é nativa e fica por cima de todo o HTML: cada menu, modal ou o Quadro a segura
 * enquanto está aberto, e ela só volta quando ninguém mais segura (R82).
 */
export function createViewCover(deps: ViewCoverDeps): ViewCover {
  const holders = new Set<symbol>();
  let covering = false;
  let turn = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cover = async (): Promise<void> => {
    covering = true;
    const mine = ++turn;
    const snapshot = await deps.capture().catch(() => null);
    if (mine !== turn) {
      return;
    }
    if (snapshot) {
      deps.onSnapshot(snapshot);
    }
    await deps.setCovered(true);
  };

  const uncover = async (): Promise<void> => {
    covering = false;
    const mine = ++turn;
    await deps.setCovered(false);
    if (mine === turn) {
      deps.onSnapshot(null);
    }
  };

  return {
    hold: () => {
      const token = Symbol('view-cover');
      holders.add(token);
      clearTimeout(timer);
      if (!covering) {
        void cover();
      }
      return () => {
        if (holders.delete(token) && holders.size === 0) {
          timer = setTimeout(() => void uncover(), RELEASE_DELAY_MS);
        }
      };
    },
    dispose: () => {
      clearTimeout(timer);
      holders.clear();
      if (covering) {
        void uncover();
      }
    }
  };
}

/** Fora da tela da IDE não há view para cobrir. */
export const ViewCoverContext = createContext<ViewCover | null>(null);

/** Segura a view do IDE enquanto `open` for verdadeiro; fechar ou desmontar libera. */
export function useCoverView(open: boolean): void {
  const cover = useContext(ViewCoverContext);
  useEffect(() => (open && cover ? cover.hold() : undefined), [open, cover]);
}
