import { useEffect, useState } from 'react';
import { type TabMemoryDto } from '@bento/core-domain';

/** Mais lento que a lista (2 s): memória muda devagar e a leitura passa pela tabela de processos. */
const MEMORY_POLL_MS = 10_000;

/** Memória de cada aba (R70), só com o ponteiro na lateral; falha fica sem número (a lista segue). */
export function useTabsMemory(open: boolean): ReadonlyMap<string, TabMemoryDto> {
  const [memory, setMemory] = useState<ReadonlyMap<string, TabMemoryDto>>(new Map());

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    let cancelled = false;
    const refresh = async (): Promise<void> => {
      const response = await window.bentoApi.agents.memory();
      if (!cancelled && response.ok) {
        setMemory(new Map(response.data.tabs.map((tab) => [tab.tabId, tab])));
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), MEMORY_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open]);

  return memory;
}
