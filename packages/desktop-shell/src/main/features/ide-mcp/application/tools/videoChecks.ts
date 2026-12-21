import { type VideoFacts, type VideoSize } from '../PageTypes';
import { type ToolContext } from '../ToolTypes';
import { resolveInsideWorkspace } from '../WorkspacePathGuard';

/** Vídeo mais curto que isso é tratado como vazio (a gravação vazia do Playwright sai com 1 s). */
const MIN_SECONDS = 1.5;
const MIN_FRAMES = 2;
/** Página ocupando menos que isso do vídeo (largura ou altura) = vídeo maior que a janela. */
const MIN_CONTENT_SHARE = 0.9;

export type { VideoFacts, VideoSize } from '../PageTypes';

export interface VideoVerdict {
  readonly empty: boolean;
  readonly warnings: ReadonlyArray<string>;
}

const fmtSeconds = (seconds: number | null) => (seconds === null ? '?' : `${seconds.toFixed(1).replace('.', ',')} s`);
const fmtKb = (bytes: number) => `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;

function contentWarnings(facts: VideoFacts): string[] {
  if (!facts.content) {
    return ['Vídeo todo cinza: nenhuma imagem da página foi gravada.'];
  }
  const { width, height } = facts;
  if (!width || !height) {
    return [];
  }
  const small = facts.content.width < width * MIN_CONTENT_SHARE || facts.content.height < height * MIN_CONTENT_SHARE;
  return small
    ? [`A página ocupa só ~${facts.content.width}x${facts.content.height} de ${width}x${height} (canto superior esquerdo, resto cinza): o tamanho do vídeo não bate com a janela. Use prepare_recording antes de gravar.`]
    : [];
}

function sizeWarnings(facts: VideoFacts, expected?: VideoSize): string[] {
  const matches = !expected || (facts.width === expected.width && facts.height === expected.height);
  return matches ? [] : [`Resolução ${facts.width ?? '?'}x${facts.height ?? '?'}, esperada ${expected.width}x${expected.height}.`];
}

function stillWarnings(facts: VideoFacts): string[] {
  return facts.samples > 1 && facts.distinct === 1 ? ['A imagem não muda o vídeo inteiro: confira se a gravação foi da aba certa.'] : [];
}

/** Julga o vídeo: vazio vira erro (sem GIF); o resto vira aviso. */
export function judgeVideo(facts: VideoFacts, expected?: VideoSize): VideoVerdict {
  const empty = (facts.seconds ?? 0) < MIN_SECONDS || (facts.frames ?? 0) < MIN_FRAMES;
  const warnings = [...sizeWarnings(facts, expected), ...(empty ? [] : [...contentWarnings(facts), ...stillWarnings(facts)])];
  return { empty, warnings };
}

/** Resumo curto do vídeo (sem caminho absoluto). */
export function describeVideo(facts: VideoFacts): string {
  return `${fmtSeconds(facts.seconds)}, ${facts.frames ?? '?'} quadros, ${facts.width ?? '?'}x${facts.height ?? '?'}, ${fmtKb(facts.bytes)}`;
}

/** Confere o vídeo da pasta da aba; sem ffmpeg ligado ao gateway, devolve null. */
export async function inspectRecording(context: ToolContext, video: string, expected?: VideoSize) {
  const gateway = context.recordings;
  if (!gateway.inspectVideo) {
    return null;
  }
  const facts = await gateway.inspectVideo(await resolveInsideWorkspace(context.workspaceDirectory, video));
  return { facts, ...judgeVideo(facts, expected) };
}

/** Mensagem de erro do vídeo vazio: nada de GIF de um vídeo sem conteúdo. */
export function emptyVideoMessage(video: string, facts: VideoFacts): string {
  return (
    `Vídeo vazio (${describeVideo(facts)}): ${video} não tem a gravação da página. ` +
    'Causas comuns: gravação parada cedo demais ou feita numa aba nova. Rode prepare_recording, ' +
    'grave de novo com o size que ele devolver e só pare depois das ações.'
  );
}
