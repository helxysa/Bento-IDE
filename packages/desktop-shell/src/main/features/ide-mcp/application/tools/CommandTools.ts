import { z } from 'zod';
import { type McpTool } from '../ToolTypes';
import { asJson } from './ToolHelpers';

/** Lista fechada: só ações de editor sem efeito fora do IDE. Sem terminal, tarefas ou depuração. */
export const ALLOWED_IDE_COMMANDS: Readonly<Record<string, string>> = {
  'core.save': 'Salvar o arquivo ativo',
  'core.saveAll': 'Salvar todos os arquivos abertos',
  'core.undo': 'Desfazer no editor ativo',
  'core.redo': 'Refazer no editor ativo'
};

const commandSchema = z.object({ command: z.string().min(1).max(100) });

export const COMMAND_TOOLS: ReadonlyArray<McpTool> = [
  {
    name: 'execute_ide_command',
    description: `Executa um comando permitido do IDE. Comandos: ${Object.entries(ALLOWED_IDE_COMMANDS)
      .map(([id, label]) => `${id} (${label})`)
      .join('; ')}.`,
    inputSchema: {
      type: 'object',
      properties: { command: { type: 'string', enum: Object.keys(ALLOWED_IDE_COMMANDS) } },
      required: ['command']
    },
    run: async (args, context) => {
      const { command } = commandSchema.parse(args);
      if (!Object.hasOwn(ALLOWED_IDE_COMMANDS, command)) {
        throw new Error('Comando não permitido.');
      }
      await context.bridge.call(context.tabId, 'executeCommand', { id: command });
      return asJson({ executed: command });
    }
  }
];
