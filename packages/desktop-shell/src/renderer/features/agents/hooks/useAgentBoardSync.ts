import { useEffect, useRef } from 'react';
import { type AgentWorkspaceDto } from '@bento/core-domain';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { boardKey, mergeBoardElements, planAgentBoard } from '../board/agentBoardScene';
import { type ExcalidrawLib } from './useExcalidrawLib';

export interface AgentBoardSyncOptions {
  readonly lib: ExcalidrawLib;
  /** Só chega quando a cena inicial já foi carregada (senão ela apagaria os cartões novos). */
  readonly api: ExcalidrawImperativeAPI | null;
  readonly workspace: AgentWorkspaceDto | null;
}

/**
 * Põe cartão para aba nova, migra cartão antigo e tira o de aba fechada; nada que a pessoa
 * arrumou é tocado. Na primeira vez, centraliza nos elementos (a rolagem não é salva na cena).
 */
export function useAgentBoardSync({ lib, api, workspace }: AgentBoardSyncOptions): void {
  const fitted = useRef(false);
  const key = boardKey(workspace);

  useEffect(() => {
    if (!api || !workspace) {
      return;
    }
    const existing: ReadonlyArray<ExcalidrawElement> = api.getSceneElementsIncludingDeleted();
    const plan = planAgentBoard(workspace, existing);
    if (plan.shapes.length > 0 || plan.removeIds.size > 0) {
      // Retângulo parcial: o restore do Excalidraw completa versão, seed e índice.
      const shapes = lib.restoreElements(plan.shapes as unknown as ExcalidrawElement[], null);
      // Fora do histórico: o desfazer da pessoa não desfaz a chegada de um agente.
      api.updateScene({
        elements: mergeBoardElements<ExcalidrawElement>(existing, shapes, plan.removeIds),
        captureUpdate: lib.CaptureUpdateAction.NEVER
      });
    }
    if (!fitted.current) {
      fitted.current = true;
      api.scrollToContent();
    }
    // Só quando a estrutura muda; `workspace` troca de objeto a cada "há X".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key, lib]);
}
