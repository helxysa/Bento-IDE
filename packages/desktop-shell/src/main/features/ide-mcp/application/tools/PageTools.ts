import { z } from 'zod';
import { type ClickRequest, type ClickTarget, type PageGateway, type ViewportOutcome } from '../PageTypes';
import { type McpTool, NO_ARGS_SCHEMA, type ToolContext } from '../ToolTypes';
import { newestVideo } from './RecordingMacroTools';
import { asJson } from './ToolHelpers';
import { describeVideo, inspectRecording } from './videoChecks';

/** Janela menor que isso (largura ou altura) dá vídeo inútil. */
const TINY_VIEWPORT = 400;

export type { ClickMode, ClickOutcome, ClickRequest, ClickTarget, PageGateway, ViewportOutcome } from '../PageTypes';

const clickSchema = z
  .object({
    role: z.string().min(1).max(40).optional(),
    name: z.string().min(1).max(200).optional(),
    text: z.string().min(1).max(200).optional(),
    selector: z.string().min(1).max(500).optional(),
    exact: z.boolean().optional(),
    nth: z.number().int().min(0).max(50).optional(),
    mode: z.enum(['auto', 'dom', 'real']).optional()
  })
  .strict()
  .refine((input) => [input.role, input.text, input.selector].filter(Boolean).length === 1, 'Dê só um alvo: role (+ name), text ou selector.')
  .refine((input) => input.name === undefined || input.role !== undefined, 'name só vale junto com role.');

const sizeSchema = z.object({ width: z.number().int().min(16).max(7680), height: z.number().int().min(16).max(4320) }).strict();
const checkSchema = z.object({ video: z.string().min(1).max(4096).optional(), size: sizeSchema.optional() }).strict();

/** Lê o gateway da página sem exigir o campo no `ToolContext` (ausente com o navegador desligado). */
export function pageOf(context: ToolContext): PageGateway {
  const page = context.page;
  if (!page) {
    throw new Error('O navegador da aba está desligado em Ferramentas.');
  }
  return page;
}

function toTarget(input: z.infer<typeof clickSchema>): ClickTarget {
  if (input.role) {
    return input.name ? { role: input.role, name: input.name } : { role: input.role };
  }
  return input.text ? { text: input.text } : { selector: input.selector ?? '' };
}

async function clickSmart(args: unknown, context: ToolContext): Promise<string> {
  const input = clickSchema.parse(args);
  const request: ClickRequest = {
    target: toTarget(input),
    mode: input.mode ?? 'auto',
    ...(input.exact !== undefined ? { exact: input.exact } : {}),
    ...(input.nth !== undefined ? { nth: input.nth } : {})
  };
  return asJson(await pageOf(context).click(context.tabId, request));
}

/** Avisos antes de gravar: janela minúscula ou mais de uma aba (a aba nova ignora o tamanho pedido). */
export function recordingWarnings(view: ViewportOutcome): string[] {
  const warnings: string[] = [];
  if (view.width < TINY_VIEWPORT || view.height < TINY_VIEWPORT) {
    warnings.push(`Janela pequena demais (${view.width}x${view.height}): aumente com browser_resize antes de gravar.`);
  }
  if (view.pages > 1) {
    warnings.push(`${view.pages} abas abertas: grave na aba atual; aba aberta depois do start pode sair com outro tamanho. Feche as outras com browser_tabs.`);
  }
  return warnings;
}

async function prepareRecording(context: ToolContext): Promise<string> {
  const view = await pageOf(context).viewport(context.tabId);
  return asJson({ size: { width: view.width, height: view.height }, dpr: view.dpr, pages: view.pages, url: view.url, warnings: recordingWarnings(view) });
}

async function checkVideo(args: unknown, context: ToolContext): Promise<string> {
  const input = checkSchema.parse(args);
  const video = input.video ?? (await newestVideo(context.workspaceDirectory));
  if (!video) {
    throw new Error('Nenhum vídeo em .bento/gravacoes.');
  }
  const check = await inspectRecording(context, video, input.size);
  if (!check) {
    throw new Error('Conferência de vídeo indisponível (ffmpeg do Playwright).');
  }
  return asJson({ video, ok: !check.empty && check.warnings.length === 0, empty: check.empty, summary: describeVideo(check.facts), warnings: check.warnings });
}

export const PAGE_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'click_smart',
    description:
      'Clica num elemento da aba ativa do navegador e, se o clique normal falhar (página animando, algo por cima, ' +
      'fora da tela), descobre o motivo e aplica o contorno na mesma chamada: espera a animação, rola até ele ou ' +
      'clica por DOM. Alvo: role + name, text ou selector (um só). mode: auto (padrão), real (só clique de usuário) ' +
      'ou dom (element.click() direto, sem escrever JavaScript). Devolve { clicked, method, reason, covering, animating, url }.',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', description: 'Papel ARIA (button, link, tab...).' },
        name: { type: 'string', description: 'Nome acessível, junto com role.' },
        text: { type: 'string', description: 'Texto visível do elemento.' },
        selector: { type: 'string', description: 'Seletor CSS.' },
        exact: { type: 'boolean', description: 'Nome/texto exato (padrão: contém).' },
        nth: { type: 'integer', minimum: 0, description: 'Qual dos vários que batem (evite: prefira um alvo único).' },
        mode: { type: 'string', enum: ['auto', 'dom', 'real'] }
      }
    },
    run: (args, context) => clickSmart(args, context)
  },
  {
    name: 'prepare_recording',
    description:
      'Antes de browser_start_video: lê o tamanho real da janela da aba ativa e devolve o size exato para passar ' +
      'ao browser_start_video, com avisos se a janela for minúscula ou houver mais de uma aba.',
    inputSchema: NO_ARGS_SCHEMA,
    run: (_args, context) => prepareRecording(context)
  },
  {
    name: 'check_video',
    description:
      'Confere um vídeo gravado (padrão: o mais novo de .bento/gravacoes) sem abrir: duração, quadros, resolução ' +
      '(compara com size, se vier), se a imagem muda e se a página ocupa o vídeo todo. Vazio volta empty: true.',
    inputSchema: {
      type: 'object',
      properties: {
        video: { type: 'string', description: 'Vídeo na pasta da aba (opcional).' },
        size: { type: 'object', properties: { width: { type: 'integer' }, height: { type: 'integer' } }, required: ['width', 'height'] }
      }
    },
    run: (args, context) => checkVideo(args, context)
  }
];
