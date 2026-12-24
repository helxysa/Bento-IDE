import { type CatalogSkill, type InstalledSkillState } from './ProjectSkill';

/** Catálogo de skills que vem com o app (arquivo de verdade, fora do app.asar). */
export interface SkillCatalogGateway {
  list(): Promise<ReadonlyArray<CatalogSkill>>;
}

/**
 * Skills dentro de `<pasta do projeto>/.claude/skills/<nome>`. Só escreve dentro dessa pasta, deixa
 * fora do git (`info/exclude`) e só apaga pasta com a marca do Bento.
 */
export interface ProjectSkillsGateway {
  inspect(projectDirectory: string, name: string): Promise<InstalledSkillState>;
  install(projectDirectory: string, skill: CatalogSkill): Promise<void>;
  remove(projectDirectory: string, name: string): Promise<void>;
  /** Worktrees e ambientes que já existiam passam a enxergar `.claude/skills` (o mesmo link da criação). */
  linkInto(projectDirectory: string, directories: ReadonlyArray<string>): Promise<void>;
}

/** "Nunca neste projeto" da pergunta de instalar, gravado por projeto. */
export interface SkillsPromptRepository {
  isDeclined(projectId: string): Promise<boolean>;
  decline(projectId: string): Promise<void>;
}

/** Ferramentas → "Instalar as skills do Bento sozinho em projetos novos". */
export type AutoInstallSetting = () => Promise<boolean>;
