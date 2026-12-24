import { ipcMain } from 'electron';
import { z } from 'zod';
import { respond } from '../../../shared/ipcRespond';
import { type GetToolsSettingsUseCase, type ToolsSettingsDto, type UpdateToolsSettingsUseCase } from '@bento/core-domain';
import { TOOLS_SETTINGS_IPC_CHANNELS } from '../../../../shared/contracts/tools-settings-ipc';

const patchSchema = z
  .object({
    browserEnabled: z.boolean().optional(),
    blockCompetingBrowsers: z.boolean().optional(),
    commandMirror: z.boolean().optional(),
    mirrorReadOnlyCommands: z.boolean().optional(),
    hotRelease: z.boolean().optional(),
    browserLean: z.boolean().optional(),
    restoreAfterReboot: z.boolean().optional(),
    autoInstallSkills: z.boolean().optional()
  })
  .strict();


const respondWith = <T>(run: () => Promise<T>) => respond(run, 'Erro nas configurações de ferramentas.');

/** Remove chaves `undefined` (exactOptionalPropertyTypes). */
function toPatch(input: z.infer<typeof patchSchema>): Partial<ToolsSettingsDto> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
}

export class ToolsSettingsIpcController {
  public constructor(
    private readonly getSettings: GetToolsSettingsUseCase,
    private readonly updateSettings: UpdateToolsSettingsUseCase
  ) {}

  public register(): void {
    ipcMain.handle(TOOLS_SETTINGS_IPC_CHANNELS.GET, () => respondWith(() => this.getSettings.execute()));
    ipcMain.handle(TOOLS_SETTINGS_IPC_CHANNELS.SET, (_event, payload: unknown) =>
      respondWith(() => this.updateSettings.execute(toPatch(patchSchema.parse(payload))))
    );
  }
}
