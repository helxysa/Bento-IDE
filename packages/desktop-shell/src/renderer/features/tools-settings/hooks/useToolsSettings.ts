import { useCallback, useEffect, useState } from 'react';
import { type ToolsSettingsDto } from '@bento/core-domain';
import { publishToolsSettings, subscribeToolsSettings, toolsSettingsSnapshot } from './toolsSettingsStore';

export interface ToolsSettingsState {
  /** null enquanto carrega. */
  readonly settings: ToolsSettingsDto | null;
  readonly error: string | null;
  readonly update: (patch: Partial<ToolsSettingsDto>) => Promise<boolean>;
}

/** Escolhas da tela "Ferramentas" (persistidas no main, em tools-settings.json). */
export function useToolsSettings(): ToolsSettingsState {
  const [settings, setSettings] = useState<ToolsSettingsDto | null>(toolsSettingsSnapshot);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToolsSettings(setSettings);
    void window.bentoApi.toolsSettings.get().then((response) => {
      if (response.ok) {
        publishToolsSettings(response.data);
      } else {
        setError(response.error.message);
      }
    });
    return unsubscribe;
  }, []);

  const update = useCallback(async (patch: Partial<ToolsSettingsDto>) => {
    const response = await window.bentoApi.toolsSettings.set(patch);
    if (!response.ok) {
      setError(response.error.message);
      return false;
    }
    setError(null);
    publishToolsSettings(response.data);
    return true;
  }, []);

  return { settings, error, update };
}
