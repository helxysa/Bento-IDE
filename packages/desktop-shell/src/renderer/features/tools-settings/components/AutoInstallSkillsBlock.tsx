import { type ToolsSettingsDto } from '@bento/core-domain';
import { SwitchToggle } from '../../../shared/ui';
import { ToolBlock } from './ToolsSettingsParts';

const SKILLS_DESCRIPTION =
  'Projeto que ainda não tem as skills do Bento recebe todas sem perguntar, em .claude/skills (fora do git). ' +
  'Desligado, a barra pergunta uma vez por projeto. As já instaladas e intocadas se atualizam sozinhas.';

/** Skills do Bento por projeto (R74): instalar sem a pergunta da barra. */
export function AutoInstallSkillsBlock({
  settings,
  onChange
}: {
  readonly settings: ToolsSettingsDto | null;
  readonly onChange: (patch: Partial<ToolsSettingsDto>) => void;
}) {
  return (
    <ToolBlock
      title="Instalar as skills do Bento sozinho em projetos novos"
      description={SKILLS_DESCRIPTION}
      control={
        <SwitchToggle
          label="Instalar as skills do Bento sozinho em projetos novos"
          checked={settings?.autoInstallSkills === true}
          disabled={!settings}
          onChange={(next) => onChange({ autoInstallSkills: next })}
        />
      }
    />
  );
}
