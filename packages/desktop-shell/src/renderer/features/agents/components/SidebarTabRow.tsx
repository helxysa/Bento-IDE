import { type AgentNodeDto, type TabMemoryDto } from '@bento/core-domain';
import { useState } from 'react';
import { FOCUS_RING, TabMenu, TabNameInput, TabTagLabel, useTabHover, useTabMenu } from '../../../shared/ui';
import { tabRowHint } from './sidebarHint';
import { SIDEBAR_INPUT } from './sidebarInput';

/** Cor que marca onde a pessoa está: a do workspace, ou o violeta do app. */
export interface SidebarAccent {
  readonly line: string;
  readonly tint: string;
}

/** Renomear e marcar, de aba de qualquer projeto. */
export interface SidebarTabActions {
  readonly rename: (tabId: string, title: string) => Promise<void>;
  readonly setTag: (tab: { readonly id: string; readonly title: string }, tag: string | null) => Promise<void>;
}

export interface SidebarTabRowProps {
  readonly actions: SidebarTabActions;
  readonly accent: SidebarAccent;
  readonly projectId: string;
  readonly folder?: string | undefined;
  readonly agent: AgentNodeDto;
  readonly current: boolean;
  readonly memory?: TabMemoryDto | undefined;
  readonly onSelect: () => void;
}

/** Uma aba do projeto, com a tag e o mesmo nome da barra. Botão direito: menu; F2: renomear. */
export function SidebarTabRow({ agent, current, memory, onSelect, accent, folder, projectId, actions }: SidebarTabRowProps) {
  const hover = useTabHover(projectId, agent.tabId, current);
  const menu = useTabMenu();
  const [editing, setEditing] = useState(false);
  const finish = (value: string | null) => {
    setEditing(false);
    const title = value?.trim();
    if (title && title !== agent.title) {
      void actions.rename(agent.tabId, title);
    }
  };
  if (editing) {
    return (
      <div className="flex h-8 items-center pl-[42px] pr-2">
        <TabNameInput initial={agent.title} label={`Nome da ${agent.title}`} testId={`sidebar-rename-${agent.tabId}`} className={SIDEBAR_INPUT} onDone={finish} />
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        {...hover}
        onClick={onSelect}
        onContextMenu={menu.open}
        onKeyDown={(event) => (event.key === 'F2' ? setEditing(true) : undefined)}
        data-testid={`sidebar-tab-${agent.tabId}`}
        title={tabRowHint(agent, memory, folder)}
        {...(current ? { 'aria-current': 'page' as const } : {})}
        className={`relative flex h-8 w-full cursor-pointer items-center gap-1 rounded-md pl-[42px] pr-2 text-left ${current ? `${accent.tint} text-zinc-100` : 'text-zinc-400 hover:bg-white/[0.05]'} ${FOCUS_RING}`}
      >
        {current ? <span aria-hidden="true" className={`absolute left-8 h-3.5 w-[3px] rounded-full ${accent.line}`} /> : null}
        <TabTagLabel tag={agent.tag} />
        <span className="truncate">{agent.title}</span>
      </button>
      {menu.position ? <TabMenu position={menu.position} tag={agent.tag} onClose={menu.close} onRename={() => setEditing(true)} onSetTag={(tag) => void actions.setTag({ id: agent.tabId, title: agent.title }, tag)} /> : null}
    </>
  );
}
