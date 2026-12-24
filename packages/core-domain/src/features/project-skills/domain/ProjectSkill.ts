/** Skill do catálogo que vem com o Bento (`resources/skills/<nome>`). */
export interface CatalogSkill {
  readonly name: string;
  /** Uma frase para a pessoa (a `description` do SKILL.md é para o modelo). */
  readonly summary: string;
  /** Sobe a cada mudança do conteúdo; versão maior = atualização. */
  readonly version: number;
  /** Hash do conteúdo da pasta do catálogo (o mesmo cálculo da pasta instalada). */
  readonly hash: string;
}

/** Marca gravada junto da skill instalada (`.bento-skill.json`): o que o Bento escreveu. */
export interface InstalledSkillMarker {
  readonly version: number;
  readonly hash: string;
}

/** Como a pasta `.claude/skills/<nome>` está no projeto. */
export interface InstalledSkillState {
  readonly exists: boolean;
  /** null = pasta sem marca do Bento (não é dele; nunca apagada nem sobrescrita). */
  readonly marker: InstalledSkillMarker | null;
  /** Hash do que está na pasta agora (sem a marca); null se não existe. */
  readonly hash: string | null;
}

export type ProjectSkillStatus = 'installed' | 'update-available' | 'edited' | 'missing';

/** O que fazer com a skill numa leitura: nada, atualizar sozinho (intocada) ou só mostrar. */
export interface SkillVerdict {
  readonly status: ProjectSkillStatus;
  /** Instalada pelo Bento e intocada, com versão nova no catálogo: atualiza sem perguntar. */
  readonly autoUpdate: boolean;
  /** Pasta do Bento (tem a marca): pode atualizar e remover. */
  readonly owned: boolean;
}

/** Só nomes do Bento, sem barra nem `..`: o caminho de instalação nunca sai de `.claude/skills/`. */
export const BENTO_SKILL_NAME = /^bento-[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isBentoSkillName(name: string): boolean {
  return name.length <= 64 && BENTO_SKILL_NAME.test(name);
}

function catalogIsNewer(catalog: CatalogSkill, marker: InstalledSkillMarker): boolean {
  return catalog.version > marker.version || (catalog.version === marker.version && catalog.hash !== marker.hash);
}

/**
 * Estado da skill: sem pasta = não instalada; pasta sem marca = de outra pessoa (fica como "editada",
 * sem botões); com marca e conteúdo igual ao gravado = do Bento, intocada (atualiza sozinha se o
 * catálogo for mais novo); conteúdo diferente = editada à mão, nunca sobrescrita sem pedido.
 */
export function skillVerdict(catalog: CatalogSkill, state: InstalledSkillState): SkillVerdict {
  if (!state.exists) {
    return { status: 'missing', autoUpdate: false, owned: false };
  }
  const { marker } = state;
  if (!marker) {
    return { status: state.hash === catalog.hash ? 'installed' : 'edited', autoUpdate: false, owned: false };
  }
  if (state.hash === catalog.hash) {
    return { status: 'installed', autoUpdate: false, owned: true };
  }
  const newer = catalogIsNewer(catalog, marker);
  if (state.hash === marker.hash) {
    return { status: newer ? 'update-available' : 'installed', autoUpdate: newer, owned: true };
  }
  return { status: newer ? 'update-available' : 'edited', autoUpdate: false, owned: true };
}
