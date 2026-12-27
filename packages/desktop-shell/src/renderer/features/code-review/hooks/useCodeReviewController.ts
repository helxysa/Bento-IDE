import { useCallback, useEffect, useState } from 'react';
import {
  type FileDiffDetail,
  type TurnDiffSummarySnapshot
} from '@bento/core-domain';
import { oneAtATime } from '../model/oneAtATime';

export interface CodeReviewControllerState {
  readonly summary: TurnDiffSummarySnapshot | null;
  readonly reviewOpen: boolean;
  readonly selectedFilePath: string | null;
  readonly fileDiff: FileDiffDetail | null;
  readonly loadingDiff: boolean;
  readonly refresh: () => Promise<void>;
  readonly openReview: (relativePath?: string) => Promise<void>;
  readonly closeReview: () => void;
  readonly selectFile: (relativePath: string) => Promise<void>;
  readonly acceptFile: (relativePath: string) => Promise<void>;
  readonly rejectFile: (relativePath: string) => Promise<void>;
  readonly acceptAll: () => Promise<void>;
  /** Abre o arquivo na área de código (editor) da aba. */
  readonly openInEditor: (relativePath: string) => void;
}

/** Vigia o worktree (git status) a cada 1,5 s, seja quem for que alterou os arquivos. */
const POLL_INTERVAL_MS = 1500;

/** O que muda no arquivo selecionado quando a IA mexe nele de novo. */
function statKey(stat: { additions: number; deletions: number; modifiedAtMs: number } | undefined): string {
  return stat ? `${stat.additions}/${stat.deletions}/${stat.modifiedAtMs}` : '';
}

/**
 * O diff do arquivo aberto é recarregado quando a lista (vigiada a cada 1,5 s) mostra que ele
 * mudou; antes ele ficava preso na versão de quando foi aberto.
 */
function useReloadStaleDiff(options: {
  readonly summary: TurnDiffSummarySnapshot | null;
  readonly reviewOpen: boolean;
  readonly fileDiff: FileDiffDetail | null;
  readonly reload: (relativePath: string) => Promise<void>;
}): void {
  const { summary, reviewOpen, fileDiff, reload } = options;
  useEffect(() => {
    if (!reviewOpen || !fileDiff) {
      return;
    }
    const current = summary?.files.find((file) => file.relativePath === fileDiff.stat.relativePath);
    if (current && statKey(current) !== statKey(fileDiff.stat)) {
      void reload(current.relativePath);
    }
  }, [summary, reviewOpen, fileDiff, reload]);
}

export function useCodeReviewController(
  workspaceDirectory: string | null,
  onModalToggle?: (open: boolean) => void
): CodeReviewControllerState {
  const [summary, setSummary] = useState<TurnDiffSummarySnapshot | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [fileDiff, setFileDiff] = useState<FileDiffDetail | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);

  const refresh = useCallback(async () => {
    if (!workspaceDirectory) {
      setSummary(null);
      return;
    }
    const response = await window.bentoApi.codeReview.getSummary(workspaceDirectory);
    if (response.ok) {
      // Mantém a referência quando nada mudou, para não redesenhar à toa a cada ciclo.
      setSummary((current) =>
        current && JSON.stringify(current) === JSON.stringify(response.data) ? current : response.data
      );
    }
  }, [workspaceDirectory]);

  useEffect(() => {
    // Uma por aba: a volta lenta da anterior não segura a primeira desta.
    const poll = oneAtATime(refresh);
    void poll();
    if (!workspaceDirectory) {
      return undefined;
    }
    const onVisible = () => {
      if (!document.hidden) {
        void poll();
      }
    };
    const timer = window.setInterval(onVisible, POLL_INTERVAL_MS);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [workspaceDirectory, refresh]);

  const loadFileDiff = useCallback(
    async (relativePath: string) => {
      if (!workspaceDirectory) {
        return;
      }
      setSelectedFilePath(relativePath);
      // Outro arquivo: some o diff anterior; o mesmo (recarga): fica na tela até chegar o novo.
      setFileDiff((current) => (current?.stat.relativePath === relativePath ? current : null));
      setLoadingDiff(true);
      const response = await window.bentoApi.codeReview.getFileDiff(
        workspaceDirectory,
        relativePath
      );
      setLoadingDiff(false);
      if (response.ok) {
        setFileDiff(response.data);
      }
    },
    [workspaceDirectory]
  );

  useReloadStaleDiff({ summary, reviewOpen, fileDiff, reload: loadFileDiff });

  const openReview = useCallback(
    async (relativePath?: string) => {
      const targetPath = relativePath ?? summary?.files[0]?.relativePath ?? null;
      setReviewOpen(true);
      onModalToggle?.(true);
      if (targetPath) {
        await loadFileDiff(targetPath);
      }
    },
    [summary, loadFileDiff, onModalToggle]
  );

  const closeReview = useCallback(() => {
    setReviewOpen(false);
    setFileDiff(null);
    onModalToggle?.(false);
  }, [onModalToggle]);

  const syncAfterDecision = useCallback(
    async (nextSummary: TurnDiffSummarySnapshot) => {
      setSummary(nextSummary);
      if (!reviewOpen) {
        return;
      }
      const nextFile = nextSummary.files[0]?.relativePath ?? null;
      if (!nextFile) {
        closeReview();
        return;
      }
      await loadFileDiff(nextFile);
    },
    [reviewOpen, closeReview, loadFileDiff]
  );

  const acceptFile = useCallback(
    async (relativePath: string) => {
      if (!workspaceDirectory) {
        return;
      }
      const response = await window.bentoApi.codeReview.acceptFile(
        workspaceDirectory,
        relativePath
      );
      if (response.ok) {
        await syncAfterDecision(response.data);
      }
    },
    [workspaceDirectory, syncAfterDecision]
  );

  const rejectFile = useCallback(
    async (relativePath: string) => {
      if (!workspaceDirectory) {
        return;
      }
      const response = await window.bentoApi.codeReview.rejectFile(
        workspaceDirectory,
        relativePath
      );
      if (response.ok) {
        await syncAfterDecision(response.data);
      }
    },
    [workspaceDirectory, syncAfterDecision]
  );

  const acceptAll = useCallback(async () => {
    if (!workspaceDirectory) {
      return;
    }
    const response = await window.bentoApi.codeReview.acceptAll(workspaceDirectory);
    if (response.ok) {
      await syncAfterDecision(response.data);
    }
  }, [workspaceDirectory, syncAfterDecision]);

  const openInEditor = useCallback(
    (relativePath: string) => {
      if (workspaceDirectory) {
        void window.bentoApi.taskTabs.openFileInEditor(workspaceDirectory, relativePath);
      }
    },
    [workspaceDirectory]
  );

  return {
    summary,
    reviewOpen,
    selectedFilePath,
    fileDiff,
    loadingDiff,
    refresh,
    openReview,
    closeReview,
    selectFile: loadFileDiff,
    acceptFile,
    rejectFile,
    acceptAll,
    openInEditor
  };
}
