import { useBoardDigest } from './useWorkspaceReminders';

/** Itens do Quadro do workspace que contêm o texto do lembrete (leitura só em texto, `read_board`). */
export function ReminderBoardItems({ workspaceId, reminder }: { readonly workspaceId: string; readonly reminder: string }) {
  const { digest, error } = useBoardDigest(workspaceId, reminder);
  if (error) {
    return <p className="px-2 py-1 text-[11px] text-rose-300">{error}</p>;
  }
  if (!digest) {
    return <p className="px-2 py-1 text-[11px] text-zinc-500">Lendo o Quadro…</p>;
  }
  if (digest.items.length === 0) {
    return <p className="px-2 py-1 text-[11px] text-zinc-500">Nada no Quadro com “{reminder}”.</p>;
  }
  return (
    <ul data-testid={`reminder-items-${reminder}`} className="max-h-40 overflow-y-auto px-2 py-1">
      {digest.items.map((item, index) => (
        <li key={`${index}-${item}`} className="py-0.5 text-[11px] text-zinc-300">
          {item}
        </li>
      ))}
    </ul>
  );
}
