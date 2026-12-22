import { useState } from 'react';
import { movedOrder } from '../model/workspaceOrder';

/**
 * Arrastar estilo kanban: durante o arraste a ordem prévia muda ao passar sobre cada cartão (os outros
 * abrem espaço na hora); soltar na grade grava; soltar fora ou Esc volta ao que era.
 */
export function useDragOrder(ids: ReadonlyArray<string>, commit: (next: ReadonlyArray<string>) => void) {
  const [drag, setDrag] = useState<{ readonly id: string; readonly preview: ReadonlyArray<string> } | null>(null);
  const order = drag ? drag.preview : ids;
  return {
    order,
    draggingId: drag?.id ?? null,
    start: (id: string) => setDrag({ id, preview: ids }),
    over: (targetId: string) =>
      setDrag((current) => {
        if (!current || current.id === targetId) {
          return current;
        }
        const preview = movedOrder(current.preview, current.id, { targetId });
        return preview.join() === current.preview.join() ? current : { ...current, preview };
      }),
    drop: () => {
      if (drag && drag.preview.join() !== ids.join()) {
        commit(drag.preview);
      }
      setDrag(null);
    },
    cancel: () => setDrag(null)
  };
}
