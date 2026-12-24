import { type ToolsSettingsDto } from '@bento/core-domain';
import { SwitchToggle } from '../../../shared/ui';
import { ToolBlock } from './ToolsSettingsParts';

const RESTORE_DESCRIPTION =
  'Depois de reiniciar o computador, cada aba volta com a tela dos terminais como estava, e os comandos que estavam rodando ' +
  'aparecem no painel "Comandos" para rodar de novo com um clique. Só os marcados com "Religar sozinho" voltam sem clique.';

/** Restaurar depois de reiniciar (R65): telas pela foto e "Religar sozinho" dos comandos marcados. */
export function RestoreAfterRebootBlock({
  settings,
  onChange
}: {
  readonly settings: ToolsSettingsDto | null;
  readonly onChange: (patch: Partial<ToolsSettingsDto>) => void;
}) {
  return (
    <ToolBlock
      title="Restaurar depois de reiniciar"
      description={RESTORE_DESCRIPTION}
      control={
        <SwitchToggle
          label="Restaurar depois de reiniciar"
          checked={settings?.restoreAfterReboot !== false}
          disabled={!settings}
          onChange={(next) => onChange({ restoreAfterReboot: next })}
        />
      }
    />
  );
}
