import { type TaskTabRepository } from '../../task-tabs';
import { type WorkspaceRepository } from '../../workspaces';
import { type CatalogSkill, isBentoSkillName, skillVerdict, type SkillVerdict } from '../domain/ProjectSkill';
import {
  type AutoInstallSetting,
  type ProjectSkillsGateway,
  type SkillCatalogGateway,
  type SkillsPromptRepository
} from '../domain/ProjectSkillsPorts';
import { type ProjectSkillsDto } from './ProjectSkillsDto';

export interface ProjectSkillsDeps {
  readonly tabs: TaskTabRepository;
  readonly workspaces: WorkspaceRepository;
  readonly catalog: SkillCatalogGateway;
  readonly skills: ProjectSkillsGateway;
  readonly prompts: SkillsPromptRepository;
  readonly autoInstall: AutoInstallSetting;
}

interface SkillsTarget {
  readonly projectId: string;
  /** Pasta vinculada do projeto (na pasta mãe, ela mesma): o cwd do Claude da aba raiz. */
  readonly directory: string;
  /** Pastas das outras abas do projeto (worktrees, ambientes): recebem o link de `.claude/skills`. */
  readonly tabDirectories: ReadonlyArray<string>;
}

interface SkillRow {
  readonly skill: CatalogSkill;
  readonly verdict: SkillVerdict;
}

/** O projeto vem da aba, conferida no registro (nunca um caminho mandado pela tela). */
async function targetOf(deps: ProjectSkillsDeps, tabId: string): Promise<SkillsTarget> {
  const tab = await deps.tabs.findById(tabId);
  if (!tab) {
    throw new Error('Aba não encontrada.');
  }
  const workspace = await deps.workspaces.findById(tab.workspaceId);
  const project = workspace?.projects.find((item) => item.id === tab.projectId);
  if (!project) {
    throw new Error('O projeto desta aba não está mais no workspace.');
  }
  const directory = project.path.value;
  const projectTabs = await deps.tabs.findByProject(project.id);
  const tabDirectories = [...new Set(projectTabs.map((item) => item.workspaceDirectory))].filter((dir) => dir !== directory);
  return { projectId: project.id, directory, tabDirectories };
}

async function readRows(deps: ProjectSkillsDeps, directory: string): Promise<ReadonlyArray<SkillRow>> {
  const catalog = await deps.catalog.list();
  return Promise.all(catalog.map(async (skill) => ({ skill, verdict: skillVerdict(skill, await deps.skills.inspect(directory, skill.name)) })));
}

async function installAll(deps: ProjectSkillsDeps, target: SkillsTarget, skills: ReadonlyArray<CatalogSkill>): Promise<void> {
  for (const skill of skills) {
    await deps.skills.install(target.directory, skill);
  }
  await deps.skills.linkInto(target.directory, target.tabDirectories);
}

/** Pergunta num projeto sem nenhuma, ou que já tem skills do Bento e o catálogo trouxe uma nova. */
function wantsOffer(rows: ReadonlyArray<SkillRow>): boolean {
  const missing = rows.filter((row) => row.verdict.status === 'missing').length;
  return missing > 0 && (missing === rows.length || rows.some((row) => row.verdict.owned));
}

async function toDto(deps: ProjectSkillsDeps, target: SkillsTarget, changedNow: ReadonlyArray<string>): Promise<ProjectSkillsDto> {
  const rows = await readRows(deps, target.directory);
  return {
    projectId: target.projectId,
    skills: rows.map(({ skill, verdict }) => ({ name: skill.name, summary: skill.summary, version: skill.version, status: verdict.status, owned: verdict.owned })),
    offerInstall: wantsOffer(rows) && !(await deps.prompts.isDeclined(target.projectId)),
    changedNow
  };
}

/**
 * Leitura do chip "Skills": atualiza sozinha a skill do Bento intocada que ficou velha e, com a opção
 * de Ferramentas ligada, instala tudo num projeto que ainda não tem nenhuma (e não disse "Nunca").
 * Editada à mão nunca é sobrescrita: fica "atualização disponível".
 */
export class GetProjectSkillsUseCase {
  public constructor(private readonly deps: ProjectSkillsDeps) {}

  public async execute(tabId: string): Promise<ProjectSkillsDto> {
    const target = await targetOf(this.deps, tabId);
    const rows = await readRows(this.deps, target.directory);
    const pending = rows.filter((row) => row.verdict.autoUpdate).map((row) => row.skill);
    if (rows.length > 0 && rows.every((row) => row.verdict.status === 'missing') && (await this.wantsAutoInstall(target.projectId))) {
      pending.push(...rows.map((row) => row.skill));
    }
    if (pending.length > 0) {
      await installAll(this.deps, target, pending);
    }
    return toDto(this.deps, target, pending.map((skill) => skill.name));
  }

  private async wantsAutoInstall(projectId: string): Promise<boolean> {
    return !(await this.deps.prompts.isDeclined(projectId)) && (await this.deps.autoInstall());
  }
}

/**
 * Instalar ou atualizar por pedido: uma skill (sobrescreve a editada, que a pessoa pediu) ou todas
 * (só as que faltam e as intocadas velhas; editada fica como está). Pasta que não é do Bento é recusada.
 */
export class InstallProjectSkillsUseCase {
  public constructor(private readonly deps: ProjectSkillsDeps) {}

  public async execute(tabId: string, name: string | null): Promise<ProjectSkillsDto> {
    const target = await targetOf(this.deps, tabId);
    const rows = await readRows(this.deps, target.directory);
    const chosen = name === null ? rows.filter((row) => row.verdict.status === 'missing' || row.verdict.autoUpdate) : [rowNamed(rows, name)];
    const foreign = chosen.find((row) => row.verdict.status !== 'missing' && !row.verdict.owned);
    if (foreign) {
      throw new Error(`Já existe .claude/skills/${foreign.skill.name} sem a marca do Bento: ela fica como está.`);
    }
    await installAll(this.deps, target, chosen.map((row) => row.skill));
    return toDto(this.deps, target, chosen.map((row) => row.skill.name));
  }
}

function rowNamed(rows: ReadonlyArray<SkillRow>, name: string): SkillRow {
  const row = isBentoSkillName(name) ? rows.find((item) => item.skill.name === name) : undefined;
  if (!row) {
    throw new Error(`A skill "${name}" não está no catálogo do Bento.`);
  }
  return row;
}

/** Remove só a pasta que o Bento instalou (com a marca); o resto do `.claude/skills` nunca é tocado. */
export class RemoveProjectSkillUseCase {
  public constructor(private readonly deps: ProjectSkillsDeps) {}

  public async execute(tabId: string, name: string): Promise<ProjectSkillsDto> {
    const target = await targetOf(this.deps, tabId);
    const row = rowNamed(await readRows(this.deps, target.directory), name);
    if (!row.verdict.owned) {
      throw new Error(`.claude/skills/${name} não foi instalada pelo Bento: ela fica como está.`);
    }
    await this.deps.skills.remove(target.directory, name);
    return toDto(this.deps, target, []);
  }
}

/** "Nunca neste projeto": a barra para de perguntar (o chip continua lá para instalar quando quiser). */
export class DeclineProjectSkillsUseCase {
  public constructor(private readonly deps: ProjectSkillsDeps) {}

  public async execute(tabId: string): Promise<ProjectSkillsDto> {
    const target = await targetOf(this.deps, tabId);
    await this.deps.prompts.decline(target.projectId);
    return toDto(this.deps, target, []);
  }
}
