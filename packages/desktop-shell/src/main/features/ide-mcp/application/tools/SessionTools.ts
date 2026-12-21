import { z } from 'zod';
import { type McpTool, type ToolContext } from '../ToolTypes';
import { checkSchema, NAME } from './FlowTools';
import { asJson } from './ToolHelpers';

const PROFILE = z
  .string()
  .regex(/^[a-z0-9][a-z0-9._-]{0,47}$/, 'Perfil: minúsculas, números, ponto, _ e hífen (ex.: qa.autora).')
  .refine((value) => !value.endsWith('.meta'), 'Perfil não pode terminar em .meta.');
const sessionSchema = z.object({ profile: PROFILE, check: checkSchema.optional(), login_flow: NAME.optional() }).strict();

const CHECK_PROPERTY = {
  type: 'object',
  description: 'Asserção que diz se a sessão ainda vale (uma chave): url_contains, text_visible ou text_hidden. Fica lembrada no perfil.',
  properties: { url_contains: { type: 'string' }, text_visible: { type: 'string' }, text_hidden: { type: 'string' } }
} as const;
const SESSION_PROPERTIES = {
  profile: { type: 'string', description: 'Nome do perfil (ex.: qa.autora, qa.gestao).' },
  check: CHECK_PROPERTY,
  login_flow: { type: 'string', description: 'Fluxo salvo (save_flow) que faz o login com secrets; renova a sessão vencida. Fica lembrado no perfil.' }
} as const;

function sessionsOf(context: ToolContext) {
  if (!context.sessions) {
    throw new Error('O navegador da aba está desligado em Ferramentas.');
  }
  return context.sessions;
}

function requestOf(args: unknown) {
  const input = sessionSchema.parse(args);
  return { profile: input.profile, check: input.check, loginFlow: input.login_flow };
}

export const SESSION_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'save_session',
    description:
      'Salva a sessão do navegador da aba (cookies e localStorage) como perfil de login em .bento/sessoes/<profile>.json ' +
      '(fora do git). Chame depois de entrar no app com o papel certo. check e login_flow ficam lembrados para o ' +
      'use_session renovar sozinho. Nada da sessão volta na resposta.',
    inputSchema: { type: 'object', properties: SESSION_PROPERTIES, required: ['profile'] },
    run: async (args, context) => asJson(await sessionsOf(context).save(context.tabId, context.workspaceDirectory, requestOf(args)))
  },
  {
    name: 'use_session',
    description:
      'Troca de papel numa chamada: restaura o perfil salvo no navegador da aba e abre a página de onde ele foi salvo. ' +
      'Com check, confere se a sessão ainda vale; se venceu e há login_flow, o Bento refaz o login pelo fluxo salvo ' +
      '(senhas de .bento/segredos.env) e salva a sessão nova, sem IA. Devolve só profile, restored, renewed e ok.',
    inputSchema: { type: 'object', properties: SESSION_PROPERTIES, required: ['profile'] },
    run: async (args, context) => asJson(await sessionsOf(context).use(context.tabId, context.workspaceDirectory, requestOf(args)))
  }
];
