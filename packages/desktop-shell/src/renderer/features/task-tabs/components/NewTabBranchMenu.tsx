import { useCoverView } from '../../../shared/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GitBranch, Plus } from 'lucide-react';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';
import { type NewTabSource, useEnvironmentRepositories } from '../hooks/useEnvironmentRepositories';
import { FOCUS_RING, type NewTabName } from '../../../shared/ui';
import { useRequestedTab } from '../hooks/useRequestedTab';
import { NewEnvironmentPanel } from './NewEnvironmentPanel';

/** Aviso do "+": a aba nova divide a pasta com as outras da raiz. */
const SAME_FOLDER_NOTICE = 'Abre na pasta do projeto: abas aqui mexem nos mesmos arquivos e na mesma branch.';

export interface NewTabBranchMenuProps {
  /** Pasta vinculada: branches principais (repositório único) ou filhos (pasta mãe). */
  readonly source: NewTabSource;
  readonly onOpenNewTab: (choice?: NewTabChoice) => void;
}

/**
 * "+" da barra de abas. A aba abre sempre na pasta do projeto, sem worktree (só o Claude cria, pelo
 * `create_worktree`). Sem branches principais nem filhos, abre direto; com branches, a base das worktrees
 * da aba; na pasta mãe, os repositórios da aba. Abas na mesma pasta mexem nos mesmos arquivos e branch.
 */
export function NewTabBranchMenu({ source, onOpenNewTab }: NewTabBranchMenuProps) {
  const mainBranches = source.project.mainBranches;
  const found = useEnvironmentRepositories(source);
  const repositories = found ?? [];
  /** Nome e tag pedidos pela lateral, até a base ser escolhida. */
  const pending = useRef<NewTabName | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useCoverView(open);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const close = (event: Event) => {
      const target = event.target;
      const isInside =
        target instanceof Node &&
        (rootRef.current?.contains(target) || menuRef.current?.contains(target));
      if (!isInside || (event instanceof KeyboardEvent && event.key === 'Escape')) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const create = (choice?: NewTabChoice) => {
    const name = pending.current;
    pending.current = null;
    setOpen(false);
    if (name || choice) {
      onOpenNewTab({ ...choice, ...name });
    } else {
      onOpenNewTab();
    }
  };

  /** Sem base para escolher, cria; senão abre o menu (`keep`: não fecha o que já está aberto). */
  const start = (keep: boolean) => {
    if (mainBranches.length === 0 && repositories.length === 0) {
      create();
      return;
    }
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) {
      setPosition({ left: rect.left, top: rect.bottom + 4 });
    }
    setOpen(keep || !open);
  };
  const handleClick = () => {
    pending.current = null;
    start(false);
  };

  useRequestedTab(source.project.id, source.ready === true && found !== null, (name) => {
    pending.current = name;
    start(true);
  });

  return (
    <div ref={rootRef} className="relative flex h-full shrink-0">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Abrir nova aba"
        title={SAME_FOLDER_NOTICE}
        data-testid="new-task-tab-button"
        className={`inline-flex h-full w-9 cursor-pointer items-center justify-center border-r border-white/[0.08] text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100 ${FOCUS_RING}`}
      >
        <Plus size={14} strokeWidth={1.7} />
      </button>

      {open
        ? createPortal(
        <ul
          ref={menuRef}
          style={{ left: position.left, top: position.top }}
          role="menu"
          data-testid="new-tab-branch-menu"
          className="fixed z-[100] min-w-[180px] rounded-xl border border-white/[0.1] bg-[#1e2026] p-1 shadow-2xl"
        >
          {repositories.length > 0 ? (
            <li>
              <NewEnvironmentPanel
                repositories={repositories}
                onCreate={(choices) => create({ repositories: choices })}
              />
            </li>
          ) : (
            <li className="px-2.5 pb-1 pt-1.5 text-[10px] text-zinc-500">Base das worktrees da aba</li>
          )}
          {(repositories.length > 0 ? [] : mainBranches).map((branch) => (
            <li key={branch}>
              <button
                type="button"
                role="menuitem"
                data-testid={`new-tab-from-${branch}`}
                onClick={() => create({ baseBranch: branch })}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/[0.07]"
              >
                <GitBranch size={12} strokeWidth={1.6} className="text-zinc-500" />
                <span className="truncate font-mono">{branch}</span>
              </button>
            </li>
          ))}
          <li data-testid="new-tab-same-folder-notice" className="max-w-[240px] px-2.5 pb-1.5 pt-1 text-[10px] text-zinc-500">
            {SAME_FOLDER_NOTICE}
          </li>
        </ul>,
        document.body
      )
        : null}
    </div>
  );
}
