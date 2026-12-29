import { type ProjectSkillDto, type ProjectSkillsDto, type ProjectSkillStatus } from '@bento/core-domain';

export const STATUS_LABELS: Readonly<Record<ProjectSkillStatus, string>> = {
  installed: 'Instalada',
  'update-available': 'Atualização disponível',
  edited: 'Editada por você',
  missing: 'Não instalada'
};

/** Chip: verde com tudo em dia, bolinha com algo faltando ou atualização disponível, neutro lendo. */
export type SkillsChipState = 'ok' | 'attention' | 'unknown';

export function chipStateOf(skills: ProjectSkillsDto | null): SkillsChipState {
  if (!skills || skills.skills.length === 0) {
    return 'unknown';
  }
  return skills.skills.every((skill) => skill.status === 'installed' || skill.status === 'edited') ? 'ok' : 'attention';
}

export type SkillAction = 'install' | 'update';

/** Botão principal da linha: Instalar (não está) ou Atualizar (versão nova); pasta de outra pessoa, nenhum. */
export function primaryActionOf(skill: ProjectSkillDto): SkillAction | null {
  if (skill.status === 'missing') {
    return 'install';
  }
  return skill.status === 'update-available' && skill.owned ? 'update' : null;
}

/** "Instalar todas" só quando falta alguma (as editadas ficam como estão). */
export function canInstallAll(skills: ProjectSkillsDto | null): boolean {
  return skills?.skills.some((skill) => skill.status === 'missing') === true;
}

/** Skills que faltam num projeto que já tem alguma: a pergunta da barra fala delas como novas. */
export function newSkillsOf(skills: ProjectSkillsDto | null): ReadonlyArray<string> {
  const list = skills?.skills ?? [];
  return list.some((skill) => skill.status !== 'missing') ? list.filter((skill) => skill.status === 'missing').map((skill) => skill.name) : [];
}

/** "Agora não" vale só nesta sessão do app (memória do renderer, por projeto). */
const dismissedThisSession = new Set<string>();

export function dismissOfferForSession(projectId: string): void {
  dismissedThisSession.add(projectId);
}

export function shouldOfferInstall(skills: ProjectSkillsDto | null): boolean {
  return skills?.offerInstall === true && !dismissedThisSession.has(skills.projectId);
}

export interface SkillsNoticeInput {
  /** A pessoa clicou no botão Skills: aviso nunca abre sozinho, porque cobre a IDE (R87). */
  readonly asked: boolean;
  readonly panelOpen: boolean;
  readonly offerPending: boolean;
  readonly reopenPending: boolean;
}

export function skillsNoticeToShow({ asked, panelOpen, offerPending, reopenPending }: SkillsNoticeInput): 'offer' | 'reopen' | null {
  if (!asked || panelOpen) {
    return null;
  }
  return offerPending ? 'offer' : reopenPending ? 'reopen' : null;
}
