import { type TaskTabRepository } from '@bento/core-domain';
import { BROWSER_ACTIVITY_IPC_CHANNELS } from '../../shared/contracts/browser-activity-ipc';
import { BROWSER_PREVIEW_IPC_CHANNELS } from '../../shared/contracts/browser-preview-ipc';
import {
  BrowserPreviewIpcController,
  BrowserPreviewRegistry,
  findChromiumBinary,
  reapOrphanBrowsers
} from '../features/browser-preview';

/** Views do Theia por aba: a aba "Navegador" vive lá dentro. */
export interface BrowserPreviewViews {
  readonly sendToTab: (tabId: string, channel: string, payload: unknown) => void;
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  /** Janela principal: a bolinha do globo fica na barra do Bento, fora do Theia. */
  readonly sendToHost: (channel: string, payload: unknown) => void;
}

export interface BrowserPreviewWiringDeps {
  readonly taskTabRepo: TaskTabRepository;
  readonly profileRoot: string;
  readonly views: BrowserPreviewViews;
  readonly isEnabled: () => Promise<boolean>;
}

export interface BrowserPreviewWiring {
  readonly registry: BrowserPreviewRegistry;
  readonly ipc: BrowserPreviewIpcController;
}

/** Navegador headless por aba (Playwright do Claude age nele; a aba Navegador do Theia assiste ao vivo). */
export function buildBrowserPreview(deps: BrowserPreviewWiringDeps): BrowserPreviewWiring {
  const { views } = deps;
  // Sobras de um Bento que morreu à força: limpas antes do primeiro navegador desta sessão subir.
  const reaped = reapOrphanBrowsers(deps.profileRoot).catch(() => 0);
  const registry = new BrowserPreviewRegistry({
    findBinary: async () => {
      await reaped;
      return findChromiumBinary();
    },
    profileRoot: deps.profileRoot,
    isEnabled: deps.isEnabled,
    resolvePortOffset: async (tabId) => (await deps.taskTabRepo.findById(tabId))?.portOffset ?? null,
    emitState: (state) => views.sendToTab(state.tabId, BROWSER_PREVIEW_IPC_CHANNELS.STATE_EVENT, state),
    emitFrame: (tabId, frame) => views.sendToTab(tabId, BROWSER_PREVIEW_IPC_CHANNELS.FRAME_EVENT, { tabId, ...frame }),
    emitActivity: (tabId, unseen) => views.sendToHost(BROWSER_ACTIVITY_IPC_CHANNELS.EVENT, { tabId, unseen })
  });
  const ipc = new BrowserPreviewIpcController(registry, (id) => views.tabIdForWebContents(id));
  return { registry, ipc };
}
