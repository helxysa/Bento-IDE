import { type ToolsSettingsDto } from '../domain/ToolsSettings';
import { type ToolsSettingsRepository } from '../domain/ToolsSettingsPorts';

export class GetToolsSettingsUseCase {
  public constructor(private readonly repository: ToolsSettingsRepository) {}

  public execute(): Promise<ToolsSettingsDto> {
    return this.repository.read();
  }
}

/** Grava a mudança e avisa quem precisa reagir na hora (ex.: fechar navegadores ao desligar). */
export class UpdateToolsSettingsUseCase {
  public constructor(
    private readonly repository: ToolsSettingsRepository,
    private readonly onChanged: (settings: ToolsSettingsDto) => Promise<void> = async () => undefined
  ) {}

  public async execute(patch: Partial<ToolsSettingsDto>): Promise<ToolsSettingsDto> {
    const settings = await this.repository.update(patch);
    await this.onChanged(settings);
    return settings;
  }
}
