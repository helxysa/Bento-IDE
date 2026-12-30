/** Quem guarda em disco algo de uma aba. */
export interface TabFileOwner {
  removeTab(tabId: string): Promise<void>;
  pruneExcept?(openTabIds: ReadonlySet<string>): Promise<unknown>;
}

/**
 * O que a aba fechada deixa em disco. `prunable` também é podado na abertura (fechamento que não
 * terminou); quem já se poda sozinho entra só em `owners`.
 */
export function tabLeftoversOf(
  prunable: ReadonlyArray<Required<TabFileOwner>>,
  listTabs: () => Promise<ReadonlyArray<{ readonly id: string }>>,
  owners: ReadonlyArray<TabFileOwner> = []
): { remove(tabId: string): Promise<void> } {
  void listTabs()
    .then((tabs) => Promise.allSettled(prunable.map((owner) => owner.pruneExcept(new Set(tabs.map((tab) => tab.id))))))
    .catch(() => undefined);
  return {
    remove: async (tabId) => {
      await Promise.allSettled([...prunable, ...owners].map((owner) => owner.removeTab(tabId)));
    }
  };
}
