import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { IconCloseButton } from '../../../shared/ui';
import { type UsageModalState } from '../hooks/chatTypes';

export interface UsageModalProps {
  readonly state: UsageModalState;
  readonly onClose: () => void;
}

interface UsageRow {
  readonly label: string;
  readonly value: string;
}

function parseUsageRows(text: string): { rows: UsageRow[]; notes: string[] } {
  const rows: UsageRow[] = [];
  const notes: string[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line.length === 0) {
      continue;
    }
    const separator = line.indexOf(': ');
    if (separator > 0 && separator < 32) {
      rows.push({ label: line.slice(0, separator), value: line.slice(separator + 2) });
    } else {
      notes.push(line);
    }
  }
  return { rows, notes };
}

export function UsageModal({ state, onClose }: UsageModalProps) {
  useEffect(() => {
    if (!state.open) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.open, onClose]);

  if (!state.open) {
    return null;
  }

  const { rows, notes } = parseUsageRows(state.text);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Uso da conta"
      data-testid="usage-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#1e2026] shadow-2xl"
      >
        <header className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-sm font-semibold text-zinc-100">Uso da conta</h2>
          <IconCloseButton size="sm" label="Fechar uso" onClick={onClose} />
        </header>

        <div className="px-5 pb-5">
          {state.loading ? (
            <div className="flex items-center gap-2 py-6 text-xs text-zinc-400">
              <Loader2 size={13} className="animate-spin" />
              <span>Consultando conta...</span>
            </div>
          ) : state.error ? (
            <p className="py-4 text-xs leading-relaxed text-rose-300">{state.error}</p>
          ) : (
            <>
              <dl className="divide-y divide-white/[0.06]">
                {rows.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-xs text-zinc-400">{row.label}</dt>
                    <dd
                      className="min-w-0 break-words text-right text-xs text-zinc-100"
                      title={row.value}
                    >
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
              {notes.map((note) => (
                <p key={note} className="mt-3 text-[11px] leading-relaxed text-zinc-500">
                  {note}
                </p>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
