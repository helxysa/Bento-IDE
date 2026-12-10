import { useCallback, useEffect, useState } from 'react';
import {
  type DiagnosticLogEntry,
  type DiagnosticLogLevel
} from '../../../../shared/contracts/diagnostics-ipc';

export type DiagnosticLevelFilter = 'all' | DiagnosticLogLevel;

export interface DiagnosticsLogsControllerState {
  readonly logFilePath: string;
  readonly entries: ReadonlyArray<DiagnosticLogEntry>;
  readonly filteredEntries: ReadonlyArray<DiagnosticLogEntry>;
  readonly filter: DiagnosticLevelFilter;
  readonly loading: boolean;
  readonly copied: boolean;
  readonly setFilter: (filter: DiagnosticLevelFilter) => void;
  readonly refresh: () => Promise<void>;
  readonly clear: () => Promise<void>;
  readonly copyAll: () => Promise<void>;
}

export function useDiagnosticsLogsController(open: boolean): DiagnosticsLogsControllerState {
  const [logFilePath, setLogFilePath] = useState('');
  const [entries, setEntries] = useState<ReadonlyArray<DiagnosticLogEntry>>([]);
  const [filter, setFilter] = useState<DiagnosticLevelFilter>('all');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const response = await window.bentoApi.diagnostics.listLogs();
    if (response.ok) {
      setLogFilePath(response.data.logFilePath);
      setEntries(response.data.entries);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open) {
      void refresh();
    }
  }, [open, refresh]);

  const clear = useCallback(async () => {
    await window.bentoApi.diagnostics.clearLogs();
    await refresh();
  }, [refresh]);

  const filteredEntries =
    filter === 'all' ? entries : entries.filter((entry) => entry.level === filter);

  const copyAll = useCallback(async () => {
    const serialized = filteredEntries.map((entry) => JSON.stringify(entry)).join('\n');
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(serialized);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }, [filteredEntries]);

  return {
    logFilePath,
    entries,
    filteredEntries,
    filter,
    loading,
    copied,
    setFilter,
    refresh,
    clear,
    copyAll
  };
}
