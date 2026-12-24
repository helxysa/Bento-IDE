import { useState } from 'react';
import { type ReclaimItemDto } from '@bento/core-domain';
import { Trash2 } from 'lucide-react';
import { FOCUS_RING } from '../../../shared/ui';
import { formatBytes } from './resourceFormat';
import { ResourceIconButton } from './ResourceIconButton';
import { SectionTitle } from './SectionTitle';

const LIST = 'divide-y divide-white/[0.08] rounded-md border border-white/[0.08] bg-[#1b1d23]';
const TAG_TEXT: Record<ReclaimItemDto['tag'], { readonly label: string; readonly tone: string }> = {
  safe: { label: 'Seguro', tone: 'text-violet-300' },
  check: { label: 'Confira', tone: 'text-zinc-300' },
  'in-use': { label: 'Em uso', tone: 'text-zinc-500' }
};

/** Quanto dá para liberar: soma do que tem ação (Seguro e Confira). */
export function reclaimableBytes(items: ReadonlyArray<ReclaimItemDto>): number {
  return items.filter((item) => item.action && item.tag !== 'in-use').reduce((total, item) => total + (item.sizeBytes ?? 0), 0);
}

function ReclaimRow(props: { readonly item: ReclaimItemDto; readonly busy: boolean; readonly onReclaim: (item: ReclaimItemDto) => void }) {
  const { item, busy, onReclaim } = props;
  const tag = TAG_TEXT[item.tag];
  return (
    <li data-testid="resources-reclaim-item" className="flex items-center gap-3 px-2.5 py-1.5">
      <span className={`w-14 shrink-0 ${tag.tone}`}>{tag.label}</span>
      <span className="min-w-0 flex-1 truncate">
        <span className="font-mono text-[10.5px] text-zinc-200">{item.title}</span>
        {item.detail ? <span className="ml-2 text-zinc-500">{item.detail}</span> : null}
      </span>
      <span className="w-20 shrink-0 text-right text-zinc-300">{item.sizeBytes === null ? '' : formatBytes(item.sizeBytes)}</span>
      <span className="flex w-6 shrink-0 justify-center">
        {item.action ? <ResourceIconButton icon={Trash2} label={`Liberar ${item.title}`} disabled={busy} onClick={() => onReclaim(item)} /> : null}
      </span>
    </li>
  );
}

function ReclaimList(props: { readonly items: ReadonlyArray<ReclaimItemDto>; readonly pending: ReadonlySet<string>; readonly onReclaim: (item: ReclaimItemDto) => void }) {
  const [showInUse, setShowInUse] = useState(false);
  const active = props.items.filter((item) => item.tag !== 'in-use');
  const inUse = props.items.filter((item) => item.tag === 'in-use');
  const visible = showInUse ? [...active, ...inUse] : active;
  return (
    <ul className={LIST}>
      {visible.map((item) => (
        <ReclaimRow key={item.id} item={item} busy={props.pending.has(item.id)} onReclaim={props.onReclaim} />
      ))}
      {inUse.length > 0 ? (
        <li>
          <button
            type="button"
            onClick={() => setShowInUse((value) => !value)}
            className={`w-full cursor-pointer px-2.5 py-1.5 text-left text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300 ${FOCUS_RING}`}
          >
            {showInUse ? 'Esconder o que está em uso' : `Em uso · ${inUse.length} itens`}
          </button>
        </li>
      ) : null}
    </ul>
  );
}

export interface ReclaimSectionProps {
  readonly items: ReadonlyArray<ReclaimItemDto>;
  readonly pending: ReadonlySet<string>;
  readonly onReclaim: (item: ReclaimItemDto) => void;
}

/** Topo da tela Recursos: o que dá para liberar no projeto e a limpeza geral do Docker, do maior para o menor. */
export function ReclaimSection({ items, pending, onReclaim }: ReclaimSectionProps) {
  const project = items.filter((item) => item.scope === 'project');
  const machine = items.filter((item) => item.scope === 'machine');
  return (
    <div className="space-y-2" data-testid="resources-reclaim">
      <SectionTitle
        title={`O que dá para liberar · ${formatBytes(reclaimableBytes(items))}`}
        description="Seguro: nada em uso se perde. Confira: pode ter algo que você quer. Em uso: só para saber."
      />
      {project.length > 0 ? <ReclaimList items={project} pending={pending} onReclaim={onReclaim} /> : <p className="px-1 text-zinc-500">Nada a liberar neste projeto</p>}
      {machine.length > 0 ? (
        <>
          <SectionTitle title="Limpeza geral do Docker" description="Fora do projeto: cache de build, containers parados e imagens sem nenhum container." />
          <ReclaimList items={machine} pending={pending} onReclaim={onReclaim} />
        </>
      ) : null}
    </div>
  );
}
