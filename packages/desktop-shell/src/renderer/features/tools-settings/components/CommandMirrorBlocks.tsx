import { type ToolsSettingsDto } from '@bento/core-domain';
import { SwitchToggle } from '../../../shared/ui';
import { MIRROR_DESCRIPTION, READ_ONLY_DESCRIPTION } from './toolsCatalog';
import { ToolBlock } from './ToolsSettingsParts';

/** Comandos do Claude no terminal do Code (e se os só de leitura entram). */
export function CommandMirrorBlocks({
  settings,
  onChange
}: {
  readonly settings: ToolsSettingsDto | null;
  readonly onChange: (patch: Partial<ToolsSettingsDto>) => void;
}) {
  const enabled = settings?.commandMirror === true;
  return (
    <>
      <ToolBlock
        title="Comandos do Claude no terminal"
        description={MIRROR_DESCRIPTION}
        control={
          <SwitchToggle
            label="Comandos do Claude no terminal"
            checked={enabled}
            disabled={!settings}
            onChange={(next) => onChange({ commandMirror: next })}
          />
        }
      />
      {enabled ? (
        <ToolBlock
          title="Também comandos só de leitura"
          description={READ_ONLY_DESCRIPTION}
          control={
            <SwitchToggle
              label="Também comandos só de leitura"
              checked={settings.mirrorReadOnlyCommands}
              disabled={false}
              onChange={(next) => onChange({ mirrorReadOnlyCommands: next })}
            />
          }
        />
      ) : null}
    </>
  );
}
