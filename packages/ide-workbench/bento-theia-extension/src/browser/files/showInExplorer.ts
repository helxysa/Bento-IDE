import { type ApplicationShell } from '@theia/core/lib/browser';
import type URI from '@theia/core/lib/common/uri';
import { type FileNavigatorFilter } from '@theia/navigator/lib/browser/navigator-filter';
import { fileUri } from '../nativePaths.js';
import { BentoNavigatorFilter } from './BentoNavigatorFilter.js';

/** Antes de revelar algo no explorador: libera a pasta escondida e espera a árvore reler (R80). */
export async function showInExplorer(filter: FileNavigatorFilter, uri: URI, model: { refresh(): unknown } | undefined): Promise<void> {
  if (filter instanceof BentoNavigatorFilter && (await filter.show(uri))) {
    await model?.refresh();
  }
}

interface ExplorerWidget {
  readonly model?: {
    refresh(): Promise<unknown>;
    revealFile(uri: URI): Promise<object | undefined>;
    selectNode(node: object): void;
    expandNode(node: object): Promise<unknown>;
  };
}

/** Ctrl+clique numa pasta vindo do Bento: abre o explorador e seleciona a pasta. */
export async function revealFolderInExplorer(shell: ApplicationShell, filter: FileNavigatorFilter, absolutePath: string): Promise<void> {
  const uri = fileUri(absolutePath);
  const widget = (await shell.revealWidget('files')) as unknown as ExplorerWidget | undefined;
  shell.expandPanel('left');
  const model = widget?.model;
  if (!model) {
    return;
  }
  await showInExplorer(filter, uri, model);
  const node = await model.revealFile(uri);
  if (node) {
    model.selectNode(node);
    await model.expandNode(node);
  }
}
