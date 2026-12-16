import { useEffect } from 'react';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { BinaryFileData, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { type ExcalidrawLib } from './useExcalidrawLib';

/**
 * Fluxo desenhado pelo Claude (`draw_flow_on_board`) com o quadro aberto: junta os elementos e as
 * imagens na cena em memória (o arquivo já foi gravado; a próxima gravação do quadro os mantém)
 * e rola até eles. Só o quadro do mesmo workspace; nada do que já está lá muda.
 */
export function useBoardFlowArrivals(lib: ExcalidrawLib, api: ExcalidrawImperativeAPI | null, workspaceId: string): void {
  useEffect(() => {
    if (!api) {
      return undefined;
    }
    return window.bentoApi.agents.onFlowAdded((flow) => {
      if (flow.workspaceId !== workspaceId) {
        return;
      }
      const existing = api.getSceneElementsIncludingDeleted();
      const known = new Set(existing.map((element) => element.id));
      const arriving = lib.restoreElements(flow.elements as ExcalidrawElement[], null).filter((element) => !known.has(element.id));
      if (arriving.length === 0) {
        return;
      }
      api.addFiles(Object.values(flow.files) as BinaryFileData[]);
      api.updateScene({ elements: [...existing, ...arriving], captureUpdate: lib.CaptureUpdateAction.IMMEDIATELY });
      api.scrollToContent(arriving, { fitToContent: true, animate: true });
    });
  }, [lib, api, workspaceId]);
}
