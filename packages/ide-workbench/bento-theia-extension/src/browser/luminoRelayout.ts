import { type ApplicationShell, MessageLoop, Widget } from '@theia/core/lib/browser';
import { type RelayoutMessenger, relayoutShell } from './shellRelayout.js';

/** O pedaço do SidePanelHandler do Theia usado aqui. */
export interface SidePanelLike {
  readonly container?: { readonly parent?: Widget | null };
  /** Fila das animações/resizes do painel (SplitPositionHandler). */
  readonly state?: { readonly pendingUpdate?: Promise<void> };
}

/** Faz o widget se medir de novo; escondido, ele mede quando aparecer. */
export const remeasure = (widget: unknown): void => MessageLoop.sendMessage(widget as Widget, Widget.ResizeMessage.UnknownSize);

const LUMINO_MESSENGER: RelayoutMessenger = {
  fit: (widget) => MessageLoop.sendMessage(widget as Widget, Widget.Msg.FitRequest),
  resize: remeasure
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Remede o split dos painéis (pai do painel lateral) e a área principal (ver `relayoutShell`). */
export function relayoutShellNow(shell: ApplicationShell, panel: SidePanelLike | undefined): void {
  relayoutShell(panel?.container?.parent, shell.mainPanel, LUMINO_MESSENGER);
}

/** Espera o resize pedido para o próximo quadro e a animação do painel; aí remede o layout. */
export async function relayoutWhenSettled(shell: ApplicationShell, panel: SidePanelLike | undefined): Promise<void> {
  await nextFrame();
  await panel?.state?.pendingUpdate;
  await nextFrame();
  relayoutShellNow(shell, panel);
}
