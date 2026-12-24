import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  BENTO_SKILL_NAME,
  type DeclineProjectSkillsUseCase,
  type GetProjectSkillsUseCase,
  type InstallProjectSkillsUseCase,
  type RemoveProjectSkillUseCase
} from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { PROJECT_SKILLS_IPC_CHANNELS } from '../../../../shared/contracts/project-skills-ipc';

const tabId = z.string().min(1).max(128);
const name = z.string().max(64).regex(BENTO_SKILL_NAME);
const tabSchema = z.object({ tabId }).strict();
const installSchema = z.object({ tabId, name: name.optional() }).strict();
const removeSchema = z.object({ tabId, name }).strict();

export interface ProjectSkillsUseCases {
  readonly get: GetProjectSkillsUseCase;
  readonly install: InstallProjectSkillsUseCase;
  readonly remove: RemoveProjectSkillUseCase;
  readonly decline: DeclineProjectSkillsUseCase;
}

/** Chip "Skills": a aba diz o projeto (conferido no registro); o nome só pode ser `bento-...` do catálogo. */
export class ProjectSkillsIpcController {
  public constructor(private readonly useCases: ProjectSkillsUseCases) {}

  public register(): void {
    const { get, install, remove, decline } = this.useCases;
    ipcMain.handle(PROJECT_SKILLS_IPC_CHANNELS.GET, (_event, payload: unknown) =>
      respond(() => get.execute(tabSchema.parse(payload).tabId), 'Erro ao ler as skills do projeto.')
    );
    ipcMain.handle(PROJECT_SKILLS_IPC_CHANNELS.INSTALL, (_event, payload: unknown) =>
      respond(() => {
        const input = installSchema.parse(payload);
        return install.execute(input.tabId, input.name ?? null);
      }, 'Erro ao instalar as skills.')
    );
    ipcMain.handle(PROJECT_SKILLS_IPC_CHANNELS.REMOVE, (_event, payload: unknown) =>
      respond(() => {
        const input = removeSchema.parse(payload);
        return remove.execute(input.tabId, input.name);
      }, 'Erro ao remover a skill.')
    );
    ipcMain.handle(PROJECT_SKILLS_IPC_CHANNELS.DECLINE, (_event, payload: unknown) =>
      respond(() => decline.execute(tabSchema.parse(payload).tabId), 'Erro ao guardar a escolha.')
    );
  }
}
