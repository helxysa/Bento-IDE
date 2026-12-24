import os from 'node:os';
import path from 'node:path';
import { isPackagedApp } from '../shared/nodeRuntime';

function resolveBentoConfigDir(): string {
  const xdgConfigHome = process.env['XDG_CONFIG_HOME']?.trim();
  const base =
    xdgConfigHome && xdgConfigHome.length > 0
      ? xdgConfigHome
      : path.join(os.homedir(), '.config');
  return path.join(base, 'bento');
}

export function resolveEnvOrConfigFile(envKey: string, fileName: string): string {
  const overridePath = process.env[envKey]?.trim();
  if (overridePath && overridePath.length > 0) {
    return overridePath;
  }
  return path.join(resolveBentoConfigDir(), fileName);
}

export function resolveTheiaAppDir(): string {
  const overrideDir = process.env['BENTO_THEIA_APP_DIR']?.trim();
  if (overrideDir && overrideDir.length > 0) {
    return overrideDir;
  }
  if (isPackagedApp()) {
    // electron-builder copia o `lib/` do Theia (backend empacotado + frontend) para resources/theia.
    return path.join(process.resourcesPath, 'theia');
  }
  return path.resolve(__dirname, '../../../ide-workbench/app-browser');
}

/** Catálogo de skills do Bento (R74): arquivo de verdade, fora do app.asar, copiado para o projeto ao instalar. */
export function resolveSkillsCatalogDir(): string {
  const overrideDir = process.env['BENTO_SKILLS_CATALOG_DIR']?.trim();
  if (overrideDir && overrideDir.length > 0) {
    return overrideDir;
  }
  if (isPackagedApp()) {
    // electron-builder copia `resources/skills` para resources/skills (extraResources).
    return path.join(process.resourcesPath, 'skills');
  }
  return path.resolve(__dirname, '../../resources/skills');
}

export interface BentoPaths {
  readonly logPath: string;
  readonly registryPath: string;
  readonly tabsPath: string;
  readonly claudeAccountsPath: string;
  readonly vaultPath: string;
  readonly claudeProfilesRoot: string;
}

/** Caminhos de dados do app: variável de ambiente `BENTO_*` ou arquivo na pasta de config. */
export function resolveBentoPaths(): BentoPaths {
  return {
    logPath: resolveEnvOrConfigFile('BENTO_LOG_PATH', path.join('logs', 'bento-error.jsonl')),
    registryPath: resolveEnvOrConfigFile('BENTO_REGISTRY_PATH', 'registry.json'),
    tabsPath: resolveEnvOrConfigFile('BENTO_TABS_PATH', 'tabs.json'),
    claudeAccountsPath: resolveEnvOrConfigFile('BENTO_CLAUDE_ACCOUNTS_PATH', 'claude-accounts.json'),
    vaultPath: resolveEnvOrConfigFile('BENTO_VAULT_PATH', 'vault.json'),
    claudeProfilesRoot: resolveEnvOrConfigFile('BENTO_CLAUDE_ACCOUNTS_DIR', 'claude-accounts')
  };
}
