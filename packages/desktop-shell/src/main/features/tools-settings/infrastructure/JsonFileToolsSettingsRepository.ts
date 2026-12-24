import fs from 'node:fs/promises';
import { z } from 'zod';
import { DEFAULT_TOOLS_SETTINGS, type ToolsSettingsDto, type ToolsSettingsRepository } from '@bento/core-domain';
import { isFileNotFound } from '../../../shared/fsErrors';
import { writeJsonAtomically } from '../../../shared/jsonFile';

/** Campo ausente (arquivo antigo ou editado à mão) volta ao padrão. */
const toolsSettingsFileSchema = z.object({
  version: z.literal(1).default(1),
  browserEnabled: z.boolean().default(DEFAULT_TOOLS_SETTINGS.browserEnabled),
  blockCompetingBrowsers: z.boolean().default(DEFAULT_TOOLS_SETTINGS.blockCompetingBrowsers),
  commandMirror: z.boolean().default(DEFAULT_TOOLS_SETTINGS.commandMirror),
  mirrorReadOnlyCommands: z.boolean().default(DEFAULT_TOOLS_SETTINGS.mirrorReadOnlyCommands),
  hotRelease: z.boolean().default(DEFAULT_TOOLS_SETTINGS.hotRelease),
  browserLean: z.boolean().default(DEFAULT_TOOLS_SETTINGS.browserLean),
  restoreAfterReboot: z.boolean().default(DEFAULT_TOOLS_SETTINGS.restoreAfterReboot),
  autoInstallSkills: z.boolean().default(DEFAULT_TOOLS_SETTINGS.autoInstallSkills)
});

/** `tools-settings.json` lido a cada uso: a próxima abertura do Claude já pega a mudança. */
export class JsonFileToolsSettingsRepository implements ToolsSettingsRepository {
  public constructor(private readonly filePath: string) {}

  public async read(): Promise<ToolsSettingsDto> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const { version: _version, ...settings } = toolsSettingsFileSchema.parse(JSON.parse(raw));
      return settings;
    } catch (error: unknown) {
      if (isFileNotFound(error)) {
        return DEFAULT_TOOLS_SETTINGS;
      }
      throw new Error(
        `Falha ao ler tools-settings.json em "${this.filePath}": ${error instanceof Error ? error.message : 'formato inválido'}`
      );
    }
  }

  /** Leitura para quem não pode falhar (abrir o Claude): arquivo inválido vale como padrão. */
  public readOrDefault(): Promise<ToolsSettingsDto> {
    return this.read().catch(() => DEFAULT_TOOLS_SETTINGS);
  }

  public async update(patch: Partial<ToolsSettingsDto>): Promise<ToolsSettingsDto> {
    const next = { ...(await this.readOrDefault()), ...patch };
    await this.writeAtomically(next);
    return next;
  }

  private writeAtomically(settings: ToolsSettingsDto): Promise<void> {
    return writeJsonAtomically(this.filePath, { version: 1, ...settings });
  }
}
