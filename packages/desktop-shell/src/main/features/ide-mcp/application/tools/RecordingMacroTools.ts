import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { drawFlow, gifFromVideo, stepSchema } from './RecordingTools';
import { asJson } from './ToolHelpers';

/** Pasta onde o bento-browser grava vídeos e prints da aba (R45). */
const RECORDINGS_DIR = path.join('.bento', 'gravacoes');
const VIDEO_EXTENSIONS = new Set(['.webm', '.mp4']);

const finishSchema = z
  .object({
    title: z.string().min(1).max(120),
    video: z.string().min(1).max(4096).optional(),
    steps: z.array(z.union([z.string().min(1).max(80), stepSchema])).max(24).optional()
  })
  .strict();

/** Vídeo mais novo da pasta de gravações da aba; null se não houver. */
export async function newestVideo(workspaceDirectory: string): Promise<string | null> {
  const dir = path.join(workspaceDirectory, RECORDINGS_DIR);
  const names = (await fs.readdir(dir).catch(() => [])).filter((name) => VIDEO_EXTENSIONS.has(path.extname(name).toLowerCase()));
  const dated = await Promise.all(names.map(async (name) => ({ name, mtime: (await fs.stat(path.join(dir, name))).mtimeMs })));
  const [newest] = dated.sort((a, b) => b.mtime - a.mtime);
  return newest ? path.join(RECORDINGS_DIR, newest.name) : null;
}

/** Passo dado só como texto vira `{ id, label }` na ordem. */
function toSteps(steps: NonNullable<z.infer<typeof finishSchema>['steps']>) {
  return steps.map((step, index) => (typeof step === 'string' ? { id: `p${index + 1}`, label: step } : step));
}

async function finishRecording(args: unknown, context: ToolContext): Promise<string> {
  const input = finishSchema.parse(args);
  const video = input.video ?? (await newestVideo(context.workspaceDirectory));
  if (!video) {
    throw new Error('Nenhum vídeo em .bento/gravacoes; pare a gravação com browser_stop_video antes.');
  }
  const gif = await gifFromVideo({ video }, context);
  const steps = input.steps && input.steps.length > 0 ? toSteps(input.steps) : null;
  const board = steps ? await drawFlow({ title: input.title, steps }, context) : null;
  return asJson({ video, ...gif, ...(board ? { board: board.board, elements: board.elements } : {}) });
}

export const RECORDING_MACRO_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'finish_recording',
    description:
      'Fecha uma gravação numa chamada só, depois de browser_stop_video: pega o vídeo mais novo de .bento/gravacoes ' +
      '(ou video), gera o GIF ao lado e, se vierem steps, desenha o fluxo no Quadro do workspace. steps pode ser só ' +
      'texto ("Login", "Painel") ou { id, label, image } com o print de cada tela.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        video: { type: 'string', description: 'Vídeo na pasta da aba (opcional; padrão: o mais novo).' },
        steps: { type: 'array', items: {}, description: 'Passos do fluxo, em ordem (opcional).' }
      },
      required: ['title']
    },
    run: (args, context) => finishRecording(args, context)
  }
];
