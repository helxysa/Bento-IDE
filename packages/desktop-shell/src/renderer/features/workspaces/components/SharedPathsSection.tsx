import { type AutomaticShare } from '../../../../shared/contracts/task-tabs-ipc';

export interface SharedPathsSectionProps {
  readonly automaticShares: ReadonlyArray<AutomaticShare>;
  readonly options: ReadonlyArray<string>;
  readonly checked: ReadonlyArray<string>;
  readonly pendingRemoval: ReadonlyArray<string>;
  readonly onToggle: (relative: string) => void;
  readonly onAdd: () => void;
}

export function SharedPathsSection({
  automaticShares,
  options,
  checked,
  pendingRemoval,
  onToggle,
  onAdd
}: SharedPathsSectionProps) {
  return (
    <div className="border-t border-white/[0.06] px-2 pb-1 pt-3" data-testid="shared-paths-section">
      <div className="flex items-center justify-between px-3">
        <p className="text-[11px] text-zinc-400">Enviado a cada nova worktree</p>
        <button
          type="button"
          onClick={onAdd}
          data-testid="shared-path-add"
          className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-white/[0.07]"
        >
          + Adicionar pasta
        </button>
      </div>

      <ul className="mt-1 max-h-44 overflow-y-auto" data-testid="shared-paths-list">
        {automaticShares.map((item) => (
          <li
            key={`auto-${item.path}`}
            data-testid={`shared-auto-${item.path}`}
            title="Enviado automaticamente"
            className="flex items-center gap-2.5 rounded-lg px-3 py-1 text-xs"
          >
            <input type="checkbox" checked disabled className="h-3.5 w-3.5 accent-sky-400/70" />
            <span className="truncate font-mono text-sky-200/80">{item.path}</span>
            <span className="ml-auto shrink-0 rounded-full bg-sky-400/10 px-2 py-px text-[10px] text-sky-300/80">
              auto · {item.note}
            </span>
          </li>
        ))}

        {options.map((relative) => (
          <li key={relative}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1 text-xs hover:bg-white/[0.05]">
              <input
                type="checkbox"
                checked={checked.includes(relative)}
                onChange={() => onToggle(relative)}
                data-testid={`shared-path-option-${relative}`}
                className="h-3.5 w-3.5 accent-zinc-300"
              />
              <span className="truncate font-mono text-zinc-100">{relative}</span>
            </label>
          </li>
        ))}
      </ul>

      {pendingRemoval.length > 0 ? (
        <p data-testid="shared-removal-warning" className="px-3 pt-1 text-[11px] text-amber-300/80">
          Vai sair de todas as worktrees ao salvar: {pendingRemoval.join(', ')}
        </p>
      ) : null}
    </div>
  );
}
