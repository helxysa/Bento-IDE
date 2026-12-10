import { useCallback, useEffect, useState } from 'react';
import {
  type SlashAutocompleteItem,
  type WorkspaceMentionCandidate
} from '../../../../shared/contracts/chat-ipc';

export interface WorkspaceChatContextState {
  readonly workspaceCandidates: ReadonlyArray<WorkspaceMentionCandidate>;
  readonly slashItems: ReadonlyArray<SlashAutocompleteItem>;
  readonly searchWorkspaceEntries: (query: string) => void;
  readonly openFileReference: (reference: string) => void;
  readonly runCommand: (command: string, execute?: boolean) => void;
}

export function useWorkspaceChatContext(
  workspaceDirectory: string | null
): WorkspaceChatContextState {
  const [workspaceCandidates, setWorkspaceCandidates] = useState<
    ReadonlyArray<WorkspaceMentionCandidate>
  >([]);
  const [slashItems, setSlashItems] = useState<ReadonlyArray<SlashAutocompleteItem>>([]);

  const searchWorkspaceEntries = useCallback(
    (query: string) => {
      if (!workspaceDirectory) {
        return;
      }
      void window.bentoApi.chat
        .listWorkspaceEntries(workspaceDirectory, query)
        .then((response) => {
          if (response.ok) {
            setWorkspaceCandidates(response.data);
          }
        })
        .catch(() => undefined);
    },
    [workspaceDirectory]
  );

  useEffect(() => {
    if (!workspaceDirectory) {
      return;
    }
    searchWorkspaceEntries('');
    void window.bentoApi.chat
      .listSlashItems(workspaceDirectory)
      .then((response) => {
        if (response.ok) {
          setSlashItems(response.data);
        }
      })
      .catch(() => undefined);
  }, [workspaceDirectory, searchWorkspaceEntries]);

  const openFileReference = useCallback(
    (reference: string) => {
      if (!workspaceDirectory) {
        return;
      }
      void window.bentoApi.taskTabs.openFileInEditor(workspaceDirectory, reference);
    },
    [workspaceDirectory]
  );

  const runCommand = useCallback((command: string, execute = false) => {
    void window.bentoApi.taskTabs.runCommandInTerminal(command, execute);
  }, []);

  return {
    workspaceCandidates,
    slashItems,
    searchWorkspaceEntries,
    openFileReference,
    runCommand
  };
}
