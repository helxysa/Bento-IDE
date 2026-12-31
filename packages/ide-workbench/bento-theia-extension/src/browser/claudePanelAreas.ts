import { type ApplicationShell } from '@theia/core/lib/browser';
import { relayoutWhenSettled, type SidePanelLike } from './luminoRelayout.js';

export interface PanelHandlerLike extends SidePanelLike {
  readonly container?: { show?(): void; hide?(): void; readonly node?: HTMLElement } & SidePanelLike['container'];
  readonly getLayoutData?: () => { readonly size?: number };
  readonly state?: { readonly expansion?: string } & SidePanelLike['state'];
}

export interface ClaudePanelAreas {
  readonly shell: ApplicationShell;
  readonly mainEmpty: () => boolean;
  readonly left: () => PanelHandlerLike | undefined;
  readonly right: () => PanelHandlerLike | undefined;
  readonly areasChanged: () => void;
  readonly relayout: () => void;
}

/** Nada aberto ao lado do CLI: área principal sem abas e painel de baixo recolhido. */
export const mainEmpty = (shell: ApplicationShell): boolean => shell.getWidgets('main').length === 0 && !shell.isExpanded('bottom');

/** Abrir ou fechar arquivo, terminal, o painel de baixo ou o explorador redimensiona o CLI. */
export function watchAreas(areas: ClaudePanelAreas): void {
  // Largura do explorador antes de o CLI ocupar tudo: o Lumino o espreme quando algo volta a abrir.
  let leftKept: number | undefined;

  const leftWidth = (): number | undefined => (areas.shell.isExpanded('left') ? areas.left()?.getLayoutData?.().size : undefined);
  const keepLeftWidth = (): void => {
    const size = leftWidth();
    if (areas.mainEmpty()) {
      leftKept ??= size;
      return;
    }
    if (leftKept && size !== undefined) {
      areas.shell.resize(leftKept, 'left');
    }
    leftKept = undefined;
  };

  // Primeiro o CLI cede o espaço; o explorador volta; e o CLI confere a conta com ele no lugar.
  const fit = async (): Promise<void> => {
    areas.areasChanged();
    await relayoutWhenSettled(areas.shell, areas.right());
    keepLeftWidth();
    await relayoutWhenSettled(areas.shell, areas.right());
    areas.areasChanged();
    areas.relayout();
  };

  // Depois do Theia assentar o widget que entrou ou saiu.
  const changed = (): void => void requestAnimationFrame(() => void fit());
  areas.shell.onDidAddWidget(changed);
  areas.shell.onDidRemoveWidget(changed);
  // Os nós vêm do shell: no `onStart` ele ainda não está no documento. Recolher muda só a classe.
  for (const node of [areas.shell.bottomPanel.node, areas.left()?.container?.node]) {
    if (node) {
      new MutationObserver(changed).observe(node, { attributes: true, attributeFilter: ['class'] });
    }
  }
  // Arrasto do explorador com o CLI ocupando tudo: a largura nova é a que volta depois.
  const dragEnded = (): void => {
    if (areas.mainEmpty()) {
      leftKept = leftWidth() ?? leftKept;
    }
  };
  window.addEventListener('pointerup', () => void requestAnimationFrame(dragEnded), true);
}
