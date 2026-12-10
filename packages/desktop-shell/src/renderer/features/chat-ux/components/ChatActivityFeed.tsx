import { ChevronRight } from 'lucide-react';
import { type ChatActivity } from '../../../../shared/contracts/chat-ipc';
import { orderActivity, pastTenseLabel } from '../hooks/chatActivity';

function Dot({ state }: { readonly state: ChatActivity['state'] }) {
  const tone =
    state === 'running'
      ? 'bento-breathe bg-zinc-300'
      : state === 'error'
        ? 'bg-rose-400/80'
        : 'bg-zinc-700';
  return <span aria-hidden className={`h-1 w-1 shrink-0 rounded-full ${tone}`} />;
}

function ActivityRow({
  item,
  nested,
  past
}: {
  readonly item: ChatActivity;
  readonly nested: boolean;
  readonly past: boolean;
}) {
  const running = item.state === 'running';
  const isStatus = item.kind === 'status';
  // Etapa do Claude em andamento = texto com brilho; ação concluída = texto apagado.
  const labelTone = isStatus && running ? 'bento-shimmer' : running ? 'text-zinc-300' : 'text-zinc-500';
  return (
    <li
      data-testid={`chat-activity-${item.id}`}
      className={`flex items-center gap-2 py-[3px] text-[11.5px] leading-4 ${
        nested ? 'ml-1 border-l border-white/[0.07] pl-3' : ''
      }`}
    >
      <Dot state={item.state} />
      <span className={`shrink-0 ${labelTone}`}>
        {past && item.state === 'done' ? pastTenseLabel(item.label) : item.label}
      </span>
      {item.detail ? (
        <span
          className={`min-w-0 truncate font-mono text-[11px] ${isStatus && running ? 'bento-shimmer' : 'text-zinc-600'}`}
          title={item.detail}
        >
          {item.detail}
        </span>
      ) : null}
    </li>
  );
}

export interface ChatActivityFeedProps {
  readonly activity: ReadonlyArray<ChatActivity>;
  readonly live: boolean;
}

const isStatus = (item: ChatActivity): boolean => item.kind === 'status';

/** Ao vivo: ações do Claude + etapa em andamento. Depois da resposta: resumo recolhido só das ações. */
export function ChatActivityFeed({ activity, live }: ChatActivityFeedProps) {
  const actions = activity.filter((item) => !isStatus(item));
  const visible = orderActivity(
    live ? activity.filter((item) => !isStatus(item) || item.state === 'running') : actions
  );

  if (visible.length === 0) {
    return live ? (
      <div role="status" className="flex items-center gap-2 px-1 py-[3px] text-[11.5px]">
        <span aria-hidden className="bento-breathe h-1 w-1 shrink-0 rounded-full bg-zinc-300" />
        <span className="bento-shimmer">Pensando</span>
      </div>
    ) : null;
  }

  const rows = (
    <ul
      className={live ? 'px-1' : 'ml-[7px] border-l border-white/[0.07] py-1 pl-3'}
      data-testid="chat-activity-list"
      role={live ? 'status' : undefined}
    >
      {visible.map((item) => (
        <ActivityRow key={item.id} item={item} nested={item.parentId !== null} past={!live} />
      ))}
    </ul>
  );

  if (live) {
    return rows;
  }
  return (
    <details className="group px-1 text-[11px]" data-testid="chat-activity-summary">
      <summary className="inline-flex cursor-pointer select-none list-none items-center gap-1 rounded-full py-0.5 pl-1 pr-2 text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-300 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={11}
          strokeWidth={2}
          className="text-zinc-600 transition-transform duration-150 group-open:rotate-90"
        />
        {actions.length} {actions.length === 1 ? 'ação' : 'ações'}
      </summary>
      {rows}
    </details>
  );
}
