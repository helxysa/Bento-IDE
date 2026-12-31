import { useState } from 'react';
import { type TabLeftoverDto, type TabLeftoversDto } from '@bento/core-domain';
import { ConfirmDialog } from '../../../shared/ui';
import { formatBytes } from '../../resources';
import { closeButtonLabel, initialChecked } from '../model/leftovers';

export interface LeftoversModalProps {
  readonly title: string;
  readonly list: TabLeftoversDto;
  readonly onConfirm: (checked: ReadonlyArray<number>) => void;
  readonly onCancel: () => void;
}

/** Aviso ao fechar uma aba que deixou servidor rodando. */
export function LeftoversModal({ title, list, onConfirm, onCancel }: LeftoversModalProps) {
  const [checked, setChecked] = useState<ReadonlyArray<number>>(() => initialChecked(list));
  const toggle = (pid: number) => setChecked((current) => (current.includes(pid) ? current.filter((item) => item !== pid) : [...current, pid]));
  return (
    <ConfirmDialog
      open
      title={`O que "${title}" deixou rodando`}
      description={list.ok ? 'O que estiver marcado é desligado junto com a aba.' : 'Não deu para conferir o que esta aba deixou rodando.'}
      confirmLabel={closeButtonLabel(list, checked.length)}
      cancelLabel="Cancelar"
      onConfirm={() => onConfirm(checked)}
      onCancel={onCancel}
    >
      <ul className="mt-3 max-h-64 overflow-y-auto">
        {list.items.map((item) => (
          <LeftoverRow key={item.pid} item={item} checked={checked.includes(item.pid)} onToggle={() => toggle(item.pid)} />
        ))}
      </ul>
    </ConfirmDialog>
  );
}

function notesOf(item: TabLeftoverDto): string {
  return [
    item.attached ? 'para junto com a aba' : '',
    item.usedBy.length > 0 ? `usado por ${item.usedBy.join(', ')}` : '',
    item.folderRemoved ? 'a pasta será apagada' : ''
  ]
    .filter(Boolean)
    .join(' · ');
}

function LeftoverRow({ item, checked, onToggle }: { readonly item: TabLeftoverDto; readonly checked: boolean; readonly onToggle: () => void }) {
  const ports = item.ports.map((port) => `:${port}`).join(' ');
  return (
    <li>
      <label className="flex min-h-8 items-center gap-2 py-1 text-xs text-zinc-300">
        <span className="flex w-4 justify-center">{item.attached ? null : <input type="checkbox" checked={checked} onChange={onToggle} />}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            {item.name} <span className="text-zinc-100">{ports}</span> · {item.folder}
          </span>
          <span className="block truncate text-zinc-500">{notesOf(item)}</span>
        </span>
        <span className="text-zinc-500">{formatBytes(item.memoryBytes)}</span>
      </label>
    </li>
  );
}
