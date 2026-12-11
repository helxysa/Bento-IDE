/** O que importa de um item da área de transferência (o `DataTransferItem` do navegador). */
export interface ClipboardItemLike {
  readonly kind: string;
  readonly type: string;
}

/** Ctrl+V cru (^V): é o que o Claude Code espera para ler a imagem da área de transferência sozinho. */
export const CLAUDE_IMAGE_PASTE_KEY = '\x16';

/**
 * Colar imagem no Claude Code: o Theia entrega o Ctrl+V do terminal à colagem nativa do navegador,
 * que só cola texto, e o Claude nunca vê o ^V que dispara a leitura da imagem (`wl-paste`/`xclip`).
 * Com imagem e sem texto, a colagem vira ^V; com texto, segue a colagem normal (bracketed paste).
 */
export function shouldForwardImagePaste(items: ReadonlyArray<ClipboardItemLike>): boolean {
  const hasText = items.some((item) => item.kind === 'string' && item.type === 'text/plain');
  const hasImage = items.some((item) => item.kind === 'file' && item.type.startsWith('image/'));
  return hasImage && !hasText;
}
