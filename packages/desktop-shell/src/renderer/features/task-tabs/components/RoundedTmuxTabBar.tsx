import { type ReactNode } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';
import { type NewTabSource } from '../hooks/useEnvironmentRepositories';
import { BranchMetaSegment } from './BranchMetaSegment';
import { CreatingTabSegment } from './CreatingTabSegment';
import { NewTabBranchMenu } from './NewTabBranchMenu';
import { OpenTabErrorSegment } from './OpenTabErrorSegment';
import { PillTabItem } from './PillTabItem';
import { RenameTaskMenu } from './RenameTaskMenu';
import { TabStrip } from './TabStrip';

export interface RoundedTmuxTabBarProps {
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly activeTab: TaskTabDto | null;
  readonly onSelectTab: (tabId: string) => void;
  readonly onCloseTab: (tab: TaskTabDto) => void;
  readonly onRenameTab: (tabId: string, title: string) => void;
  /** "Renomear tarefa": aba e branches juntos; devolve o erro ou null. */
  readonly onRenameTask: (tabId: string, title: string) => Promise<string | null>;
  readonly onOpenNewTab: (choice?: NewTabChoice) => void;
  readonly newTabSource: NewTabSource;
  readonly reviewSlot?: ReactNode;
  /** Abas sendo criadas no main: um segmento "Criando…" por aba, até ela chegar. */
  readonly creatingTabs?: number;
  readonly openError: string | null;
  readonly onClearOpenError: () => void;
}

/** Barra de abas estilo tmux: abas e botões são segmentos da altura toda, separados por linha fina. */
export function RoundedTmuxTabBar({
  tabs,
  activeTab,
  onSelectTab,
  onCloseTab,
  onRenameTab,
  onRenameTask,
  onOpenNewTab,
  newTabSource,
  reviewSlot,
  creatingTabs = 0,
  openError,
  onClearOpenError
}: RoundedTmuxTabBarProps) {
  return (
    <div
      role="tablist"
      aria-label="Abas da sessão"
      className="flex h-9 items-stretch justify-between border-b border-white/[0.07] bg-[#16181d]"
    >
      {/* Mínimo de uma aba e o "+", para as branches à direita não sumirem com as abas. */}
      <div className="flex min-w-[14rem] items-stretch">
        <TabStrip creating={creatingTabs} revealKey={[activeTab?.id, ...tabs.map((tab) => `${tab.id}:${tab.title}`)].join('|')}>
          {tabs.map((tab) => (
            <PillTabItem
              key={tab.id}
              tab={tab}
              projectId={newTabSource.project.id}
              isActive={tab.id === activeTab?.id}
              onSelect={() => onSelectTab(tab.id)}
              onClose={() => onCloseTab(tab)}
              onRename={(title) => onRenameTab(tab.id, title)}
            />
          ))}
          {Array.from({ length: creatingTabs }, (_, index) => (
            <CreatingTabSegment key={`creating-${index}`} />
          ))}
        </TabStrip>

        <NewTabBranchMenu
          source={newTabSource}
          onOpenNewTab={onOpenNewTab}
        />
      </div>

      {openError ? <OpenTabErrorSegment message={openError} onClose={onClearOpenError} /> : null}

      <div className="flex shrink-0 items-stretch">
        {reviewSlot}
        {activeTab ? <BranchMetaSegment tab={activeTab} /> : null}
        {activeTab ? <RenameTaskMenu tab={activeTab} onRenameTask={onRenameTask} /> : null}
      </div>
    </div>
  );
}
