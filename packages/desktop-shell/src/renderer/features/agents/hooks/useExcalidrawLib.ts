import { useEffect, useState } from 'react';

export type ExcalidrawLib = typeof import('@excalidraw/excalidraw');

let loading: Promise<ExcalidrawLib> | null = null;

/** Carrega o Excalidraw só quando o quadro abre: o pacote é grande (R35, FF-24). */
export function useExcalidrawLib(): { readonly lib: ExcalidrawLib | null; readonly error: string | null } {
  const [lib, setLib] = useState<ExcalidrawLib | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loading ??= import('@excalidraw/excalidraw');
    loading.then(
      (loaded) => {
        if (!cancelled) {
          setLib(loaded);
        }
      },
      (cause: unknown) => {
        loading = null;
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Falha ao carregar o Excalidraw.');
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return { lib, error };
}
