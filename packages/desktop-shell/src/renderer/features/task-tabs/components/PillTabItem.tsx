import { useRef, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { FOCUS_RING, IconCloseButton, useTabHover } from '../../../shared/ui';
import { renamedTitle } from '../model/tabShortcuts';

/** Mesmo limite do domínio (`TaskTabTitle`). */
const MAX_TITLE_LENGTH = 40;

export interface PillTabItemProps {
  readonly tab: TaskTabDto;
  readonly projectId: string;
  readonly isActive: boolean;
  readonly onSelect: () => void;
  readonly onClose: () => void;
  readonly onRename: (title: string) => void;
}

function TabTitleInput({ tab, onDone }: { readonly tab: TaskTabDto; readonly onDone: (title: string | null) => void }) {
  const [draft, setDraft] = useState(tab.title);
  // Enter/Esc já fecham; o blur que vem quando o campo some não pode renomear de novo (nem desfazer o Esc).
  const closed = useRef(false);
  const done = (title: string | null) => {
    if (!closed.current) {
      closed.current = true;
      onDone(title);
    }
  };
  return (
    <input
      autoFocus
      aria-label={`Nome da ${tab.title}`}
      data-testid={`rename-tab-${tab.index}`}
      value={draft}
      maxLength={MAX_TITLE_LENGTH}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => done(renamedTitle(draft, tab.title))}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        // Sem isto Enter/Espaço selecionariam a aba e Alt+número, Alt+T e Ctrl+J agiriam nas abas.
        event.stopPropagation();
        if (event.key === 'Enter') {
          done(renamedTitle(draft, tab.title));
        } else if (event.key === 'Escape') {
          done(null);
        }
      }}
      className="w-[130px] bg-transparent text-[11px] font-medium text-zinc-100 outline-none"
    />
  );
}

export function PillTabItem({ tab, projectId, isActive, onSelect, onClose, onRename }: PillTabItemProps) {
  const [editing, setEditing] = useState(false);
  const hover = useTabHover(projectId, tab.id, isActive || editing);
  // Aba ativa com o fundo da área de baixo e linha violeta no topo: parece "ligada" ao conteúdo.
  const tabStyle = isActive
    ? "bg-fundo text-zinc-100 before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--bento-accent,rgba(167,139,250,0.7))] before:content-['']"
    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200';

  const dotStyle =
    tab.status === 'active'
      ? 'bg-emerald-400'
      : tab.status === 'background'
        ? 'bg-sky-400/80'
        : 'border border-zinc-500 bg-transparent';

  const finishEditing = (title: string | null) => {
    setEditing(false);
    if (title) {
      onRename(title);
    }
  };

  return (
    <div
      role="tab"
      tabIndex={0}
      aria-selected={isActive}
      data-testid={`task-tab-${tab.index}`}
      title={`${tab.branchName ? `${tab.branchName} • ${tab.workspaceDirectory}` : tab.workspaceDirectory}\nDuplo clique ou F2 para renomear`}
      {...hover}
      onClick={onSelect}
      onDoubleClick={() => setEditing(true)}
      onKeyDown={(event) => {
        if (event.key === 'F2') {
          event.preventDefault();
          setEditing(true);
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      className={`relative flex h-full shrink-0 cursor-pointer items-center gap-2 border-r border-white/[0.08] pl-3 pr-1.5 text-[11px] font-medium ${FOCUS_RING} ${tabStyle}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
      {editing ? (
        <TabTitleInput tab={tab} onDone={finishEditing} />
      ) : (
        <span className="max-w-[160px] truncate max-xl:max-w-[11vw]">{tab.title}</span>
      )}
      <IconCloseButton
        size="sm"
        label={`Fechar ${tab.title}`}
        testId={`close-tab-${tab.index}`}
        onClick={onClose}
      />
    </div>
  );
}
