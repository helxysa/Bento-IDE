import { useCoverView } from '../../../shared/ui';
import { useCallback, useState } from 'react';
import { PenLine } from 'lucide-react';
import { MAX_TAB_TITLE_LENGTH, ownTaskBranches, taggedName, taskBranchName, type TaskTabDto } from '@bento/core-domain';
import { BAR_SEGMENT, BAR_SEGMENT_TONES, FOCUS_RING, useCloseOnOutside, namedTab } from '../../../shared/ui';

export interface RenameTaskMenuProps {
  readonly tab: TaskTabDto;
  /** Devolve a mensagem de erro, ou null quando a aba e as branches já trocaram. */
  readonly onRenameTask: (tabId: string, title: string) => Promise<string | null>;
}

function RenameTaskForm({ tab, onDone, onRenameTask }: { readonly tab: TaskTabDto; readonly onDone: () => void } & Pick<RenameTaskMenuProps, 'onRenameTask'>) {
  const [draft, setDraft] = useState(tab.title);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const repositories = ownTaskBranches(tab).length;
  const named = namedTab(draft);
  // Só `feat:` marca a aba: a branch fica a do nome atual.
  const preview = draft.trim() ? taskBranchName(taggedName(named.tag ?? tab.tag, named.title ?? tab.title)) : '—';
  const submit = async () => {
    setSaving(true);
    const message = await onRenameTask(tab.id, draft);
    setSaving(false);
    if (message) {
      setError(message);
    } else {
      onDone();
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex w-[280px] flex-col gap-1.5 p-2.5 text-[11px]"
    >
      <input
        autoFocus
        aria-label="Nome da tarefa"
        data-testid="rename-task-input"
        value={draft}
        maxLength={MAX_TAB_TITLE_LENGTH}
        disabled={saving}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        className="rounded-md border border-white/[0.08] bg-[#181a1f] px-2 py-1 text-zinc-100 outline-none focus:border-violet-400/60"
      />
      <p className="text-zinc-400">
        Branch <span className="font-mono text-[10.5px] text-zinc-200">{preview}</span>
        {repositories > 1 ? ` em ${repositories} repositórios` : ''}
      </p>
      <p className="text-zinc-500">A pasta não muda com a aba aberta: o Claude retoma a conversa pelo caminho dela.</p>
      {error ? (
        <p role="alert" data-testid="rename-task-error" className="text-rose-300">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * "Renomear tarefa": o nome da aba e a branch dela em todos os repositórios, juntos (Enter confirma,
 * Esc fecha). Só aparece em aba com branch própria (worktree do `create_worktree` ou do ambiente).
 */
export function RenameTaskMenu({ tab, onRenameTask }: RenameTaskMenuProps) {
  const [open, setOpen] = useState(false);
  // Sem branch própria o menu some: não pode continuar segurando a view.
  useCoverView(open && ownTaskBranches(tab).length > 0);
  const close = useCallback(() => setOpen(false), []);
  const ref = useCloseOnOutside(open, close);
  if (ownTaskBranches(tab).length === 0) {
    return null;
  }
  return (
    <div ref={ref} className="relative flex h-full shrink-0">
      <button
        type="button"
        aria-label="Renomear tarefa"
        aria-expanded={open}
        title="Renomear tarefa: nome da aba e branch juntos"
        data-testid="rename-task-button"
        onClick={() => setOpen(!open)}
        className={`${BAR_SEGMENT} ${open ? BAR_SEGMENT_TONES.active : BAR_SEGMENT_TONES.idle} ${FOCUS_RING}`}
      >
        <PenLine size={12} strokeWidth={1.6} />
      </button>
      {open ? (
        <div data-testid="rename-task-menu" className="absolute right-0 top-full z-[100] mt-1 rounded-md border border-white/[0.14] bg-[#1b1d23] shadow-2xl">
          <RenameTaskForm key={tab.id} tab={tab} onDone={close} onRenameTask={onRenameTask} />
        </div>
      ) : null}
    </div>
  );
}
