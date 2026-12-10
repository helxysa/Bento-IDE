import { type FileDiffStatSnapshot } from '@bento/core-domain';

export interface TouchOrderLabel {
  /** Ordem em que o Claude tocou o arquivo pela primeira vez (1, 2, 3...); null = origem desconhecida. */
  readonly order: number | null;
  /** "tocado N vezes" só quando passou de uma. */
  readonly repeated: number | null;
}

/**
 * A lista já vem ordenada (tocados primeiro, pela primeira vez), então o número é a posição
 * entre os tocados; ele não muda quando o mesmo arquivo é tocado de novo.
 */
export function touchOrderLabels(files: ReadonlyArray<FileDiffStatSnapshot>): TouchOrderLabel[] {
  let order = 0;
  return files.map((file) => {
    if (file.firstTouchedAtMs === null) {
      return { order: null, repeated: null };
    }
    order += 1;
    return { order, repeated: file.touchCount > 1 ? file.touchCount : null };
  });
}
