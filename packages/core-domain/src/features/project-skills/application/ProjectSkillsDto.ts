import { type ProjectSkillStatus } from '../domain/ProjectSkill';

export interface ProjectSkillDto {
  readonly name: string;
  readonly summary: string;
  readonly version: number;
  readonly status: ProjectSkillStatus;
  /** Pasta com a marca do Bento: dá para atualizar e remover. */
  readonly owned: boolean;
}

/** Skills do Bento no projeto da aba (a pasta vinculada, que é o cwd do Claude da aba raiz). */
export interface ProjectSkillsDto {
  readonly projectId: string;
  readonly skills: ReadonlyArray<ProjectSkillDto>;
  /**
   * A barra pergunta (se a pessoa não disse "Nunca neste projeto"): projeto sem nenhuma skill do Bento,
   * ou com alguma instalada pelo Bento e outra do catálogo faltando (skill nova numa versão nova).
   */
  readonly offerInstall: boolean;
  /** Instaladas ou atualizadas sozinhas nesta leitura: o Claude já aberto só as vê depois de reabrir. */
  readonly changedNow: ReadonlyArray<string>;
}
