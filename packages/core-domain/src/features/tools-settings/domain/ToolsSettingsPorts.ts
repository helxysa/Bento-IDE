import { type ToolsSettingsDto } from './ToolsSettings';

/** Onde as escolhas da tela "Ferramentas" ficam guardadas (arquivo JSON no main). */
export interface ToolsSettingsRepository {
  read(): Promise<ToolsSettingsDto>;
  /** Grava só os campos enviados e devolve a configuração inteira. */
  update(patch: Partial<ToolsSettingsDto>): Promise<ToolsSettingsDto>;
}
