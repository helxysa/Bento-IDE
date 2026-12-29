import { useState } from 'react';
import { ArrowRight, ChevronLeft, FolderGit2, GitBranch } from 'lucide-react';
import { type TaskTabDto } from '@bento/core-domain';
import { BAR_SEGMENT, BAR_SEGMENT_TONES, FOCUS_RING } from '../../../shared/ui';
import { originOf, startsCollapsed } from '../model/branchMeta';

/**
 * Branch de origem → worktree da aba ativa. Com várias worktrees ou texto comprido começa recolhido
 * (só o ícone); clicar abre e fecha. A escolha vale por aba enquanto a página estiver aberta.
 */
export function BranchMetaSegment({ tab }: { readonly tab: TaskTabDto }) {
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({});
  const expanded = choices[tab.id] ?? !startsCollapsed(tab);
  const origin = originOf(tab);
  const fullText = tab.branchName ? `${origin} → ${tab.branchName}` : origin;
  const repositories = tab.checkouts.length;

  return (
    <button
      type="button"
      data-testid="active-tab-meta"
      aria-expanded={expanded}
      title={`${fullText}\n${tab.workspaceDirectory}\n${expanded ? 'Clique para recolher' : 'Clique para ver as branches'}`}
      onClick={() => setChoices((current) => ({ ...current, [tab.id]: !expanded }))}
      className={`${BAR_SEGMENT} ${BAR_SEGMENT_TONES.idle} ${FOCUS_RING} hidden font-normal md:inline-flex`}
    >
      <GitBranch size={12} strokeWidth={1.6} className="text-zinc-500" />
      {expanded ? (
        <>
          <span data-testid="active-tab-origin" className="max-w-[260px] truncate max-xl:max-w-[12vw]">
            {origin}
          </span>
          {tab.branchName ? (
            <>
              <ArrowRight size={11} strokeWidth={1.6} className="text-zinc-600" />
              <FolderGit2 size={12} strokeWidth={1.6} className="text-zinc-500" />
              <span data-testid="active-tab-worktree" className="max-w-[180px] truncate max-xl:max-w-[9vw]">
                {tab.branchName}
              </span>
            </>
          ) : null}
          <ChevronLeft size={12} strokeWidth={1.6} className="text-zinc-600" />
        </>
      ) : repositories > 1 ? (
        <span className="text-zinc-500">{repositories}</span>
      ) : null}
    </button>
  );
}
