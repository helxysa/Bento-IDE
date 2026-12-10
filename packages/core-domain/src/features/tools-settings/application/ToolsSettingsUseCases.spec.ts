import { describe, expect, it } from 'vitest';
import { DEFAULT_TOOLS_SETTINGS, type ToolsSettingsDto } from '../domain/ToolsSettings';
import { type ToolsSettingsRepository } from '../domain/ToolsSettingsPorts';
import { GetToolsSettingsUseCase, UpdateToolsSettingsUseCase } from './ToolsSettingsUseCases';

function memoryRepo(): ToolsSettingsRepository {
  let current: ToolsSettingsDto = DEFAULT_TOOLS_SETTINGS;
  return {
    read: async () => current,
    update: async (patch) => {
      current = { ...current, ...patch };
      return current;
    }
  };
}

describe('use cases da tela Ferramentas', () => {
  it('lê a configuração atual', async () => {
    expect(await new GetToolsSettingsUseCase(memoryRepo()).execute()).toEqual(DEFAULT_TOOLS_SETTINGS);
  });

  it('grava só o campo pedido e avisa a mudança com a configuração inteira', async () => {
    const seen: ToolsSettingsDto[] = [];
    const update = new UpdateToolsSettingsUseCase(memoryRepo(), async (settings) => void seen.push(settings));
    const saved = await update.execute({ browserEnabled: false });
    expect(saved).toEqual({ browserEnabled: false, blockCompetingBrowsers: true });
    expect(seen).toEqual([saved]);
  });
});
