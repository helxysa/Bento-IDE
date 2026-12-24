import { type ProjectSkillDto, type ProjectSkillsDto } from '@bento/core-domain';
import { FOCUS_RING, HIT_AREA_SMALL } from '../../../shared/ui';
import { canInstallAll, primaryActionOf, STATUS_LABELS } from '../model/skillsView';
import { SkillButton } from './SkillButton';

export interface SkillsPanelProps {
  readonly skills: ProjectSkillsDto | null;
  readonly error: string | null;
  readonly pending: string | null;
  readonly onClose: () => void;
  readonly onInstall: (name: string | null) => void;
  readonly onRemove: (name: string) => void;
  /** Instalou ou atualizou com o Claude aberto: oferece reabrir mantendo a conversa. */
  readonly onReopenClaude: (() => void) | null;
}

function summaryOf(skills: ProjectSkillsDto | null): string {
  if (!skills) {
    return 'Lendo…';
  }
  const installed = skills.skills.filter((skill) => skill.owned).length;
  return `${installed} de ${skills.skills.length} no projeto · .claude/skills, fora do git`;
}

function SkillRow({ skill, busy, onInstall, onRemove }: { readonly skill: ProjectSkillDto; readonly busy: boolean; readonly onInstall: () => void; readonly onRemove: () => void }) {
  const action = primaryActionOf(skill);
  return (
    <li data-testid={`skill-row-${skill.name}`} className="flex items-start gap-3 rounded-md border border-white/[0.08] bg-[#1b1d23] px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10.5px] text-zinc-100">{skill.name}</span>
          <span data-testid={`skill-status-${skill.name}`} className={skill.status === 'installed' ? 'text-emerald-300/80' : 'text-zinc-500'}>
            {STATUS_LABELS[skill.status]}
          </span>
        </div>
        <p className="mt-0.5 text-zinc-400">{skill.summary}</p>
        {skill.status !== 'missing' && !skill.owned ? <p className="mt-0.5 text-zinc-500">A pasta não tem a marca do Bento: fica como está.</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {action ? (
          <SkillButton tone="primary" testId={`skill-${action}-${skill.name}`} disabled={busy} onClick={onInstall}>
            {action === 'install' ? 'Instalar' : 'Atualizar'}
          </SkillButton>
        ) : null}
        {skill.owned ? (
          <SkillButton testId={`skill-remove-${skill.name}`} disabled={busy} onClick={onRemove}>
            Remover
          </SkillButton>
        ) : null}
      </div>
    </li>
  );
}

/** Painel do chip "Skills" no padrão "status line": cada skill do catálogo com o estado e a ação. */
export function SkillsPanel({ skills, error, pending, onClose, onInstall, onRemove, onReopenClaude }: SkillsPanelProps) {
  const busy = pending !== null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Skills do Bento" data-testid="skills-panel" onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div onClick={(event) => event.stopPropagation()} className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] text-[11px] shadow-2xl">
        <header className="flex h-7 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1">
          <span className="flex h-5 shrink-0 items-center rounded-md bg-violet-300 px-2 font-medium text-zinc-900">Skills</span>
          <span className="min-w-0 flex-1 truncate px-2 text-zinc-300" data-testid="skills-summary">
            {summaryOf(skills)}
          </span>
          <button type="button" aria-label="Fechar Skills" onClick={onClose} className={`h-5 w-5 shrink-0 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100 ${HIT_AREA_SMALL} ${FOCUS_RING}`}>
            ✕
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
          {error ? <p role="alert" className="text-rose-300">{error}</p> : null}
          <ul className="space-y-2">
            {(skills?.skills ?? []).map((skill) => (
              <SkillRow key={skill.name} skill={skill} busy={busy} onInstall={() => onInstall(skill.name)} onRemove={() => onRemove(skill.name)} />
            ))}
          </ul>
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-white/[0.08] px-3 py-2">
          {onReopenClaude ? (
            <SkillButton testId="skills-panel-reopen" onClick={onReopenClaude}>
              Reabrir o Claude (mantém a conversa)
            </SkillButton>
          ) : null}
          <SkillButton tone="primary" testId="skills-install-all" disabled={busy || !canInstallAll(skills)} onClick={() => onInstall(null)}>
            Instalar todas
          </SkillButton>
        </footer>
      </div>
    </div>
  );
}
