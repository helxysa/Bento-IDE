import { Copy, RefreshCw, Terminal, Trash2 } from 'lucide-react';
import {
  type DiagnosticLogEntry,
  type DiagnosticLogLevel
} from '../../../../shared/contracts/diagnostics-ipc';
import { IconCloseButton, PillButton } from '../../../shared/ui';
import { FluencySummary } from './FluencySummary';
import { SessionTimings } from './SessionTimings';
import {
  type DiagnosticLevelFilter,
  useDiagnosticsLogsController
} from '../hooks/useDiagnosticsLogsController';

const LEVEL_STYLES: Readonly<Record<DiagnosticLogLevel, string>> = {
  error: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  warn: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  info: 'border-sky-500/30 bg-sky-500/15 text-sky-300'
};

const FILTER_OPTIONS: ReadonlyArray<{ readonly id: DiagnosticLevelFilter; readonly label: string }> =
  [
    { id: 'all', label: 'Todos' },
    { id: 'error', label: 'Erros' },
    { id: 'warn', label: 'Avisos' },
    { id: 'info', label: 'Info' }
  ];

function LogEntryCard({ entry }: { readonly entry: DiagnosticLogEntry }) {
  const timeLabel = new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour12: false });
  return (
    <li className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span
          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${LEVEL_STYLES[entry.level]}`}
        >
          {entry.level}
        </span>
        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
          {entry.scope}
        </span>
        <span className="font-mono text-[10px] text-zinc-400">{entry.event}</span>
        <span className="ml-auto font-mono text-[10px] text-zinc-500">{timeLabel}</span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">{entry.message}</p>
      {entry.details ? (
        <pre className="mt-2 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#14161b] p-2 font-mono text-[10px] text-zinc-400">
          {JSON.stringify(entry.details, null, 2)}
        </pre>
      ) : null}
      {entry.stack ? (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-[10px] text-zinc-500 hover:text-zinc-300">
            Ver stack trace
          </summary>
          <pre className="mt-1 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#14161b] p-2 font-mono text-[10px] text-rose-300/80">
            {entry.stack}
          </pre>
        </details>
      ) : null}
    </li>
  );
}

export interface DiagnosticsLogsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function DiagnosticsLogsModal({ open, onClose }: DiagnosticsLogsModalProps) {
  const controller = useDiagnosticsLogsController(open);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostics-logs-title"
      data-testid="diagnostics-logs-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#1e2026] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="diagnostics-logs-title"
              className="flex items-center gap-2 text-sm font-semibold text-zinc-100"
            >
              <Terminal size={14} strokeWidth={1.6} className="text-sky-400" />
              <span>Logs e Diagnóstico</span>
            </h2>
            <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
              {controller.logFilePath || '~/.config/bento/logs/bento-error.jsonl'}
            </p>
          </div>
          <IconCloseButton label="Fechar logs" onClick={onClose} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#1b1d23] px-5 py-2.5">
          <div className="flex items-center gap-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => controller.setFilter(opt.id)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                  controller.filter === opt.id
                    ? 'border-sky-400/35 bg-sky-500/15 text-sky-300'
                    : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <PillButton variant="ghost" onClick={() => void controller.refresh()} className="px-2.5 py-1 text-[11px]">
              <RefreshCw size={11} strokeWidth={1.6} />
              <span>Atualizar</span>
            </PillButton>
            <PillButton variant="secondary" onClick={() => void controller.copyAll()} className="px-2.5 py-1 text-[11px]">
              <Copy size={11} strokeWidth={1.6} />
              <span>{controller.copied ? 'Copiado!' : 'Copiar'}</span>
            </PillButton>
            <PillButton variant="ghost" onClick={() => void controller.clear()} className="px-2.5 py-1 text-[11px] text-rose-300">
              <Trash2 size={11} strokeWidth={1.6} />
              <span>Limpar</span>
            </PillButton>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {controller.loading ? null : <SessionTimings entries={controller.entries} />}
          {controller.loading ? null : <FluencySummary entries={controller.entries} />}
          {controller.loading ? (
            <p className="py-10 text-center text-xs text-zinc-500">Carregando logs...</p>
          ) : controller.filteredEntries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-10 text-center text-xs text-zinc-500">
              Nenhum evento registrado para este filtro ainda.
            </p>
          ) : (
            <ul className="space-y-2">
              {controller.filteredEntries.map((entry) => (
                <LogEntryCard key={entry.id} entry={entry} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
