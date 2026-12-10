import { type ReactNode } from 'react';
import { ArrowRight, FolderGit2, GitBranch } from 'lucide-react';
import { type TaskTabDto } from '@bento/core-domain';
import { NewTabBranchMenu } from './NewTabBranchMenu';
import { PillTabItem } from './PillTabItem';

export interface RoundedTmuxTabBarProps {
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly activeTab: TaskTabDto | null;
  readonly onSelectTab: (tabId: string) => void;
  readonly onCloseTab: (tab: TaskTabDto) => void;
  readonly onOpenNewTab: (baseBranch?: string) => void;
  readonly mainBranches: ReadonlyArray<string>;
  readonly onMenuOpenChange: (isOpen: boolean) => void;
  readonly reviewSlot?: ReactNode;
}

export function RoundedTmuxTabBar({
  tabs,
  activeTab,
  onSelectTab,
  onCloseTab,
  onOpenNewTab,
  mainBranches,
  onMenuOpenChange,
  reviewSlot
}: RoundedTmuxTabBarProps) {
  return (
    <div
      role="tablist"
      aria-label="Abas da sessão"
      className="flex h-9 items-center justify-between gap-2 border-b border-white/[0.07] bg-[#16181d] px-2.5"
    >
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <PillTabItem
            key={tab.id}
            tab={tab}
            isActive={tab.id === activeTab?.id}
            onSelect={() => onSelectTab(tab.id)}
            onClose={() => onCloseTab(tab)}
          />
        ))}

        <NewTabBranchMenu
          mainBranches={mainBranches}
          onOpenNewTab={onOpenNewTab}
          onMenuOpenChange={onMenuOpenChange}
        />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {reviewSlot}
        {activeTab ? (
          <div
            data-testid="active-tab-meta"
            className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 text-[10px] text-zinc-400 md:flex"
          >
            <GitBranch size={11} strokeWidth={1.6} className="text-zinc-500" />
            <span data-testid="active-tab-origin" title="Branch de origem">
              {activeTab.isRootTab ? 'raiz' : (activeTab.baseBranch ?? 'HEAD')}
            </span>
            {activeTab.branchName ? (
              <>
                <ArrowRight size={11} strokeWidth={1.6} className="text-zinc-600" />
                <FolderGit2 size={11} strokeWidth={1.6} className="text-zinc-500" />
                <span
                  data-testid="active-tab-worktree"
                  title={activeTab.workspaceDirectory}
                  className="max-w-[180px] truncate"
                >
                  {activeTab.branchName}
                </span>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
