import { type TaskTabDto } from '@bento/core-domain';
import { IconCloseButton } from '../../../shared/ui';

export interface PillTabItemProps {
  readonly tab: TaskTabDto;
  readonly isActive: boolean;
  readonly onSelect: () => void;
  readonly onClose: () => void;
}

export function PillTabItem({ tab, isActive, onSelect, onClose }: PillTabItemProps) {
  const pillStyle = isActive
    ? 'border-white/[0.14] bg-[#22252d] text-zinc-100'
    : 'border-transparent bg-transparent text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200';

  const dotStyle =
    tab.status === 'active'
      ? 'bg-emerald-400'
      : tab.status === 'background'
        ? 'bg-sky-400/80'
        : 'border border-zinc-500 bg-transparent';

  return (
    <div
      role="tab"
      tabIndex={0}
      aria-selected={isActive}
      data-testid={`task-tab-${tab.index}`}
      title={tab.branchName ? `${tab.branchName} • ${tab.workspaceDirectory}` : tab.workspaceDirectory}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      className={`flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border pl-2.5 pr-1 text-[11px] font-medium transition-colors ${pillStyle}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
      <span className="max-w-[130px] truncate">{tab.title}</span>
      <IconCloseButton
        size="sm"
        label={`Fechar ${tab.title}`}
        testId={`close-tab-${tab.index}`}
        onClick={onClose}
      />
    </div>
  );
}
