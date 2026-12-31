import { useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { FOCUS_RING, IconCloseButton, TabMenu, TabNameInput, TabTagLabel, useTabHover, useTabMenu } from '../../../shared/ui';
import { renamedTitle } from '../model/tabShortcuts';

export interface PillTabItemProps {
  readonly tab: TaskTabDto;
  readonly projectId: string;
  readonly isActive: boolean;
  readonly onSelect: () => void;
  readonly onClose: () => void;
  readonly onRename: (title: string) => void;
  readonly onSetTag: (tag: string | null) => void;
}

export function PillTabItem({ tab, projectId, isActive, onSelect, onClose, onRename, onSetTag }: PillTabItemProps) {
  const menu = useTabMenu();
  const [editing, setEditing] = useState(false);
  const hover = useTabHover(projectId, tab.id, isActive || editing);
  // Aba ativa com o fundo da área de baixo e linha violeta no topo: parece "ligada" ao conteúdo.
  const tabStyle = isActive
    ? "bg-[#181a1f] text-zinc-100 before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-violet-300/80 before:content-['']"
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
    <>
      <div
        role="tab"
        tabIndex={0}
        aria-selected={isActive}
        data-testid={`task-tab-${tab.index}`}
        title={`${tab.branchName ? `${tab.branchName} • ${tab.workspaceDirectory}` : tab.workspaceDirectory}\nDuplo clique ou F2 para renomear · botão direito: tags`}
        onContextMenu={menu.open}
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
        <TabTagLabel tag={tab.tag} />
        {editing ? (
          <TabNameInput
            initial={tab.title}
            label={`Nome da ${tab.title}`}
            testId={`rename-tab-${tab.index}`}
            className="w-[130px] bg-transparent text-[11px] font-medium text-zinc-100 outline-none"
            onDone={(value) => finishEditing(value === null ? null : renamedTitle(value, tab.title))}
          />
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
      {/* Irmão da aba: dentro dela, o clique e o Espaço do menu selecionariam a aba. */}
      {menu.position ? <TabMenu position={menu.position} tag={tab.tag} onClose={menu.close} onRename={() => setEditing(true)} onSetTag={onSetTag} /> : null}
    </>
  );
}
