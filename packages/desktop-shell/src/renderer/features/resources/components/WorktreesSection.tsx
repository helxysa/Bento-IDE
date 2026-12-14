import { type WorktreeResourceDto } from '@bento/core-domain';
import { SectionTitle } from './ContainersSection';
import { formatBytes } from './resourceFormat';

/** Worktree fora da pasta vinculada vem com o caminho inteiro: mostra só o fim (o inteiro fica no hover). */
function shortLabel(worktree: WorktreeResourceDto): string {
  if (worktree.isRoot) {
    return 'Raiz';
  }
  return worktree.label.startsWith('/') ? worktree.label.split('/').slice(-2).join('/') : worktree.label;
}

function WorktreeRow({ worktree }: { readonly worktree: WorktreeResourceDto }) {
  const tabs = worktree.tabTitles.length > 0 ? worktree.tabTitles.join(', ') : 'Sem aba';
  return (
    <li data-testid="resources-worktree" className="flex items-center gap-3 px-2.5 py-1.5">
      <span className="min-w-0 flex-1 truncate" title={worktree.directory}>
        <span className="font-mono text-[10.5px] text-zinc-100">{shortLabel(worktree)}</span>
        {worktree.branchName ? <span className="ml-2 font-mono text-[10.5px] text-zinc-500">{worktree.branchName}</span> : null}
      </span>
      <span className="w-40 shrink-0 truncate text-zinc-400">{tabs}</span>
      <span className="w-28 shrink-0 text-zinc-400">{worktree.dirty ? 'Alterações pendentes' : ''}</span>
      <span className="w-20 shrink-0 text-right text-zinc-300" title="Disco, sem contar links compartilhados">
        {formatBytes(worktree.diskBytes)}
      </span>
      <span className="w-20 shrink-0 text-right text-zinc-300" title="RAM dos processos da aba (terminal, Claude e navegador)">
        {worktree.tabTitles.length > 0 ? formatBytes(worktree.memoryBytes) : ''}
      </span>
    </li>
  );
}

/** Worktrees do projeto: branch, aba, pendência, disco e RAM. */
export function WorktreesSection({ worktrees }: { readonly worktrees: ReadonlyArray<WorktreeResourceDto> }) {
  return (
    <div className="space-y-2">
      <SectionTitle
        title="Worktrees"
        description="Cópias do código, uma por aba. Ocupam disco; a RAM é dos processos da aba (terminal, Claude e navegador)."
      />
      <section className="rounded-md border border-white/[0.08] bg-[#1b1d23]">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-2.5 py-1.5 text-zinc-500">
          <span className="flex-1">Pasta e branch</span>
          <span className="w-40 shrink-0">Aba</span>
          <span className="w-28 shrink-0" />
          <span className="w-20 shrink-0 text-right">Disco</span>
          <span className="w-20 shrink-0 text-right">RAM</span>
        </div>
        <ul className="divide-y divide-white/[0.08]">
          {worktrees.map((worktree) => (
            <WorktreeRow key={worktree.directory} worktree={worktree} />
          ))}
        </ul>
      </section>
    </div>
  );
}
