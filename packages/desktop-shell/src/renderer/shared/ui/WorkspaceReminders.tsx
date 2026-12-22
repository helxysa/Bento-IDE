import { useState } from 'react';
import { Tag, X } from 'lucide-react';
import { MAX_REMINDER_LENGTH } from '@bento/core-domain';
import { HIT_AREA_ICON } from './hitArea';
import { ReminderBoardItems } from './ReminderBoardItems';
import { useCloseOnOutside } from './useCloseOnOutside';
import { useReminders } from './useWorkspaceReminders';

export interface WorkspaceRemindersProps {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly reminders: ReadonlyArray<string> | undefined;
}

const ICON = `${HIT_AREA_ICON} inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100`;

/**
 * Lembretes do workspace: ícone com bolinha quando há algo pendente; no menu, pôr (Enter), tirar (×)
 * e clicar no lembrete para ver os itens do Quadro que falam dele.
 */
export function WorkspaceReminders({ workspaceId, workspaceName, reminders: initial }: WorkspaceRemindersProps) {
  const { reminders, save } = useReminders(workspaceId, initial ?? []);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const ref = useCloseOnOutside(open, () => setOpen(false));
  const add = () => {
    if (draft.trim()) {
      void save([...reminders, draft]);
      setDraft('');
    }
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Lembretes de ${workspaceName}`}
        title={reminders.length > 0 ? `Pendente: ${reminders.join(', ')}` : 'Lembretes'}
        data-testid={`reminders-${workspaceName}`}
        className={ICON}
      >
        <Tag size={12} strokeWidth={1.6} />
        {reminders.length > 0 ? <span data-testid={`reminders-dot-${workspaceName}`} className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-violet-300" /> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-7 z-20 w-60 rounded-md border border-white/[0.14] bg-[#181a1f] p-1 shadow-lg">
          {reminders.map((reminder) => (
            <div key={reminder} className="rounded hover:bg-white/[0.04]">
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setExpanded((value) => (value === reminder ? null : reminder))}
                  className="min-w-0 flex-1 cursor-pointer truncate px-2 py-1 text-left text-[11px] text-zinc-100"
                >
                  {reminder}
                </button>
                <button type="button" aria-label={`Tirar ${reminder}`} onClick={() => void save(reminders.filter((item) => item !== reminder))} className="cursor-pointer px-1.5 text-zinc-500 hover:text-zinc-100">
                  <X size={11} strokeWidth={1.6} />
                </button>
              </div>
              {expanded === reminder ? <ReminderBoardItems workspaceId={workspaceId} reminder={reminder} /> : null}
            </div>
          ))}
          <input
            value={draft}
            maxLength={MAX_REMINDER_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && add()}
            placeholder="Novo lembrete"
            aria-label="Novo lembrete"
            className="mt-1 h-6 w-full rounded border border-white/[0.08] bg-[#1b1d23] px-2 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:border-violet-300/50 focus:outline-none"
          />
        </div>
      ) : null}
    </div>
  );
}
